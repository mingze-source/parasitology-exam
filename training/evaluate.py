"""Score a model on the held-out photos.

    python evaluate.py dataset.npz model

Each photo is looked at twice, whole and zoomed in on the middle, and the two answers are averaged.
"""
import json
import sys

import numpy as np
import tensorflow as tf

TEMPERATURE = .9       # calibration: makes the percentage match how often the answer is right
SURE = .82             # from here on an answer counts as confident


def predict(model, photos):
    total = 0
    run = tf.function(lambda a: model(a, training=False)[1])
    for zoom in (1, .65):
        cut = int(144 - 144 * zoom)
        logits = [run(tf.image.resize(tf.cast(photos[k:k + 64, cut:288 - cut, cut:288 - cut], tf.float32), (256, 256))).numpy()
                  for k in range(0, len(photos), 64)]
        total = total + tf.nn.softmax(np.concatenate(logits) / TEMPERATURE).numpy() / 2
    return total


def main(dataset, name):
    data = np.load(dataset)
    with open(name + '.json', encoding='utf-8') as f:
        classes = json.load(f)['classes']
    test = data['heldout'] & np.array([not n.startswith('〔') for n in data['y']])   # 〔…〕 are the non-parasite classes
    label = np.array([classes.index(n) for n in data['y'][test]])
    q = predict(tf.keras.models.load_model(name + '.keras', compile=False), data['X'][test])
    order = np.argsort(-q, 1)
    first, sure = order[:, 0] == label, q.max(1) >= SURE
    print('photos %d' % len(label))
    print('first answer right %.1f%%' % (first.mean() * 100))
    print('right answer in top three %.1f%%' % ((order[:, :3] == label[:, None]).any(1).mean() * 100))
    if sure.any():
        print('right when confident %.1f%% (%.0f%% of photos)' % (first[sure].mean() * 100, sure.mean() * 100))


if __name__ == '__main__':
    main(*sys.argv[1:3])
