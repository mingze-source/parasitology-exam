"""Find out which species are easily mixed up, using training photos only.

    python confusion.py dataset.npz siglip_features.npy confusion.npz

A small classifier on SigLIP 2 image features is trained five times, each time leaving out a fifth
of the photos and then answering exactly those. Every crop of one photo stays in the same fold.
siglip_features.npy holds 1,536 numbers per photo: attention-pooled (768) and averaged (768)
outputs of the SigLIP 2 B/16-256 image encoder. Photo ids look like "<photo>/<crop>".
"""
import sys

import numpy as np
import tensorflow as tf


def unit(v):
    return v / np.linalg.norm(v, axis=1, keepdims=True) * 20


def fit(x, y, weight, classes):
    tf.keras.utils.set_random_seed(0)
    model = tf.keras.Sequential([
        tf.keras.Input((x.shape[1],)),
        tf.keras.layers.Dropout(.4),
        tf.keras.layers.Dense(classes, kernel_regularizer=tf.keras.regularizers.l2(1e-4)),
    ])
    rate = tf.keras.optimizers.schedules.CosineDecay(1e-3, max(1, len(y) // 256) * 8)
    model.compile(tf.keras.optimizers.Adam(rate), tf.keras.losses.SparseCategoricalCrossentropy(True))
    model.fit(x, y, 256, 8, verbose=0, sample_weight=weight)
    return model


def main(dataset, features, out):
    data = np.load(dataset)
    classes = sorted(set(data['y']))
    label = np.array([classes.index(n) for n in data['y']])
    train = ~data['heldout']
    f = np.load(features).astype('f4')
    x = np.concatenate([unit(f[:, :768]), unit(f[:, 768:])], 1)
    x = (x - x[train].mean(0)) / (x[train].std(0) + 1e-3)

    photo = np.array([str(i).split('/')[0] for i in data['id']])
    ids, which = np.unique(photo, return_inverse=True)
    fold = np.random.RandomState(0).permutation(len(ids))[which] % 5

    weight = 1 / np.sqrt(np.maximum(np.bincount(label[train], minlength=len(classes))[label], 4))
    weight /= weight[train].mean()
    shares = np.zeros((len(label), len(classes)), 'f4')      # held-out photos keep zeros and are never used
    for k in range(5):
        learn, ask = train & (fold != k), train & (fold == k)
        if ask.any():
            model = fit(x[learn], label[learn], weight[learn], len(classes))
            shares[ask] = tf.nn.softmax(model.predict(x[ask], 512, verbose=0)).numpy()
    print('out-of-fold accuracy %.3f' % (shares[train].argmax(1) == label[train]).mean())
    np.savez(out, shares=shares)


if __name__ == '__main__':
    main(*sys.argv[1:4])
