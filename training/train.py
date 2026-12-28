"""Train the parasite classifier.

    python train.py dataset.npz confusion.npz out --epochs 4 --steps 800 [--warm previous.keras]

One photo is used for three things at once: which species it is, which of the 164 morphological
features can be seen, and which life stage it shows. The website uses the last two to explain
its answer. See README.md for the dataset format.
"""
import argparse
import json
from pathlib import Path

import numpy as np
import tensorflow as tf

SIZE = 256          # network input
CROP = 288          # stored photo size
BATCH = 32
STAGES = ['egg', 'cyst', 'troph', 'larva', 'adult', 'blood']
FEATURES = json.loads((Path(__file__).parent / 'features.json').read_text(encoding='utf-8'))
FEATURE_NAMES = sorted({name for stages in FEATURES.values() for names in stages.values() for name in names})

# Protozoa are photographed in many stains, so they (and the non-parasite classes) are recoloured in training.
RECOLOURED = {
    '痢疾阿米巴', '大腸阿米巴', '哈氏阿米巴', '微小阿米巴', '嗜碘阿米巴', '雙核阿米巴', '齒齦阿米巴', '巴氏阿米巴',
    '梨形鞭毛蟲', '唇形鞭毛蟲', '人芽囊原蟲', '棘阿米巴', '福氏內格里阿米巴', '大腸纖毛蟲',
    '〔非蟲〕空白視野或雜質', '〔非蟲〕混淆物質',
}


# ---------------------------------------------------------------- targets

def feature_targets(labels, stages):
    """Feature targets, a mask of the features that may be scored, and the life stage of each photo.

    When the stage is unknown, only features shared by every stage count as present, and features
    that belong to some stages are masked out instead of being taught as absent.
    """
    column = {name: i for i, name in enumerate(FEATURE_NAMES)}
    target = np.zeros((len(labels), len(FEATURE_NAMES)), 'f4')
    mask = np.ones_like(target)
    stage = np.zeros((len(labels), len(STAGES)), 'f4')
    for n, (label, s) in enumerate(zip(labels, stages)):
        known = FEATURES.get(label)
        if not known:
            continue
        if s:
            stage[n, STAGES.index(s)] = 1
            target[n, [column[f] for f in known[s]]] = 1
        else:
            every, some = set.intersection(*map(set, known.values())), set.union(*map(set, known.values()))
            target[n, [column[f] for f in every]] = 1
            mask[n, [column[f] for f in some - every]] = 0
    return target, mask, stage


def confusion_margin(label, shares):
    """How far apart each pair of species must be pushed: up to 1.5 for pairs that are often mixed up.

    `shares` are out-of-fold predictions on the training photos (confusion.py), never on test photos.
    """
    confusion = np.zeros((shares.shape[1],) * 2, 'f4')
    np.add.at(confusion, label, shares)
    confusion /= np.maximum(confusion.sum(1, keepdims=True), 1e-6)
    np.fill_diagonal(confusion, 0)
    return 1.5 * np.minimum(1, confusion / .08)


def sampling_weights(label, shares, photo_weight):
    """Draw rare species and difficult photos more often. Photos no model recognises are left alone: they may be mislabelled."""
    count = np.bincount(label)
    own = shares[np.arange(len(label)), label]
    p = photo_weight / np.sqrt(np.maximum(count[label], 4))
    p = p * np.where(own < .02, 1., 1 + .8 * (1 - own))
    return p / p.sum()


# ---------------------------------------------------------------- augmentation

def chance(p, change, image):
    return tf.cond(tf.random.uniform([]) < p, lambda: change(image), lambda: image)


def small_target(a):
    """A small target seen through an eyepiece: throw away detail, then enlarge again."""
    side = tf.cast(tf.exp(tf.random.uniform([], tf.math.log(44.), tf.math.log(150.))), tf.int32)
    return tf.image.resize(tf.image.resize(a, (side, side), antialias=True), (SIZE, SIZE), method='bicubic')


def out_of_focus(a):
    sigma = tf.random.uniform([], .8, 3.2)
    k = tf.exp(-tf.range(-7., 8.) ** 2 / 2 / sigma ** 2)
    k /= tf.reduce_sum(k)

    def blur(x):
        return tf.nn.conv2d(tf.nn.conv2d(x, k[:, None, None, None], 1, 'SAME'), k[None, :, None, None], 1, 'SAME')
    blurred = blur(tf.transpose(a, (2, 0, 1))[..., None]) / blur(tf.ones((1, SIZE, SIZE, 1)))
    return tf.transpose(blurred[..., 0], (1, 2, 0))


def recolour(a):
    """Map light and dark onto the colours of another stain (trichrome, haematoxylin, iodine and others)."""
    grey = tf.reduce_mean(a, -1, keepdims=True)
    low, high = tf.reduce_min(grey), tf.reduce_max(grey)
    grey = (grey - low) / (high - low + 1.)
    light = tf.constant([[238, 214, 228], [226, 226, 240], [214, 232, 222], [242, 226, 196], [240, 236, 232]], tf.float32)
    dark = tf.constant([[120, 40, 95], [45, 40, 95], [30, 75, 85], [110, 60, 20], [70, 55, 60]], tf.float32)
    b = light[tf.random.uniform([], 0, 5, tf.int32)]
    d = dark[tf.random.uniform([], 0, 5, tf.int32)]
    k = tf.random.uniform([], .4, 1.)
    return a * (1 - k) + k * (d + (b - d) * grey)


def eyepiece_scale(a):
    """Draw the ruler of a measuring eyepiece across the photo."""
    offset = tf.random.uniform([], 20., SIZE - 20.)
    width = tf.random.uniform([], 1., 2.6)
    step = tf.random.uniform([], 14., 60.)
    r = tf.range(SIZE, dtype=tf.float32)
    y, x = r[:, None], r[None, :]
    ticks = (tf.abs(tf.math.floormod(x, step) - step / 2) < width) & (y > offset) & (y < offset + step * .5)
    line = (tf.abs(y - offset) < width) | ticks
    line = tf.cond(tf.random.uniform([]) < .5, lambda: line, lambda: tf.transpose(line))
    return tf.where(line[..., None], a * .35 + 12., a)


def augment(a, may_recolour):
    """Turn a clean stored photo into something a phone held to an eyepiece could have taken."""
    a = tf.image.random_flip_left_right(tf.cast(a, tf.float32))
    a = tf.image.rot90(a, tf.random.uniform([], 0, 4, tf.int32))
    side = tf.cast(tf.random.uniform([], .55, 1.) * CROP, tf.int32)
    a = tf.image.resize(tf.image.random_crop(a, (side, side, 3)), (SIZE, SIZE))
    a = chance(.6, small_target, a)
    a = chance(.3, out_of_focus, a)
    a = tf.cond((tf.random.uniform([]) < .35) & may_recolour, lambda: recolour(a), lambda: a)
    a = chance(.12, eyepiece_scale, a)
    a = (a - 128) * tf.random.uniform([], .6, 1.35) + 128 + tf.random.uniform([], -35, 35)   # contrast, brightness
    a = a * tf.random.uniform([1, 1, 3], .78, 1.22)                                          # white balance
    a = tf.where(tf.random.uniform([]) < .12,                                                # nearly grey
                 tf.reduce_mean(a, -1, keepdims=True) * tf.random.uniform([1, 1, 3], .8, 1.2), a)
    a = a + tf.random.normal(tf.shape(a)) * tf.random.uniform([], 0, 9)                      # sensor noise
    dark_corners = tf.random.uniform([]) < .15
    yy, xx = tf.meshgrid(tf.range(SIZE, dtype=tf.float32), tf.range(SIZE, dtype=tf.float32), indexing='ij')
    radius = tf.sqrt((yy - SIZE / 2) ** 2 + (xx - SIZE / 2) ** 2)
    a = tf.where(dark_corners & (radius[..., None] > SIZE * tf.random.uniform([], .46, .6)), 8., a)
    return tf.clip_by_value(a, 0, 255)


def blend_pairs(images, targets):
    """Half of the batches are mixed lightly with their own mirror order (mixup)."""
    use, amount = tf.random.uniform([]), tf.random.uniform([], .0, .4)
    u = tf.where(use < .5, amount, 0.)
    return images * (1 - u) + images[::-1] * u, targets * (1 - u) + targets[::-1] * u


# ---------------------------------------------------------------- model and loss

def build_model(classes):
    """EfficientNetV2B0 (ImageNet weights) with three heads; the early blocks and all batch norms stay frozen."""
    base = tf.keras.applications.EfficientNetV2B0(include_top=False, pooling='avg', input_shape=(SIZE, SIZE, 3))
    reached = False
    for layer in base.layers:
        reached = reached or layer.name.startswith('block4a')
        layer.trainable = reached and not isinstance(layer, tf.keras.layers.BatchNormalization)
    image = tf.keras.Input((SIZE, SIZE, 3))
    pooled = base(image, training=False)
    h = tf.keras.layers.Dropout(.3)(pooled)
    species = tf.keras.layers.Dense(classes, name='head')(h)
    feature = tf.keras.layers.Dense(len(FEATURE_NAMES), name='attr')(h)
    stage = tf.keras.layers.Dense(len(STAGES), name='stage')(h)
    model = tf.keras.Model(image, [pooled, species, feature, stage])
    trainer = tf.keras.Model(image, tf.keras.layers.Concatenate()([species, feature, stage]))
    return model, trainer


def make_loss(classes, margin):
    nf, ns = len(FEATURE_NAMES), len(STAGES)
    margin = tf.constant(margin, tf.float32)

    def loss(target, predicted):
        label, feature, mask, stage = tf.split(target, [classes, nf, nf, ns], 1)
        species_p, feature_p, stage_p = tf.split(predicted, [classes, nf, ns], 1)
        # Look-alikes get a head start, so the right species has to win by a wider margin.
        species = tf.nn.softmax_cross_entropy_with_logits(
            label * .95 + .05 / classes, species_p + tf.matmul(label, margin))
        # Most features are absent from most photos, so the ones that are present weigh more.
        features = tf.nn.sigmoid_cross_entropy_with_logits(feature, feature_p) * (1 + feature * 6) * mask
        life = tf.reduce_sum(-stage * tf.nn.log_softmax(stage_p), 1)
        return species + .05 * tf.reduce_sum(features, 1) + .3 * life
    return loss


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('dataset')
    ap.add_argument('confusion')
    ap.add_argument('out')
    ap.add_argument('--epochs', type=int, default=4)
    ap.add_argument('--steps', type=int)
    ap.add_argument('--lr', type=float, default=3e-4)
    ap.add_argument('--warm', help='continue from this .keras model (same classes and features)')
    args = ap.parse_args()

    data = np.load(args.dataset)
    photos, names = data['X'], data['y']
    shares = np.load(args.confusion)['shares']
    classes = sorted(set(names))
    label = np.array([classes.index(n) for n in names])
    train = np.where(~data['heldout'])[0]              # test photos never reach training or the confusion table
    targets = np.concatenate([np.eye(len(classes), dtype='f4')[label], *feature_targets(names, data['stage'])], 1)
    margin = confusion_margin(label[train], shares[train])
    p = sampling_weights(label[train], shares[train], data['weight'][train])
    may_recolour = np.isin(names, list(RECOLOURED))

    rng = np.random.RandomState(0)

    def draw():
        while True:
            for i in rng.choice(train, len(train), p=p):
                yield photos[i], i

    target_table, recolour_table = tf.constant(targets), tf.constant(may_recolour)
    batches = (tf.data.Dataset
               .from_generator(draw, output_signature=(tf.TensorSpec((CROP, CROP, 3), tf.uint8), tf.TensorSpec((), tf.int32)))
               .map(lambda a, i: (augment(a, recolour_table[i]), i), tf.data.AUTOTUNE)
               .batch(BATCH)
               .map(lambda a, i: blend_pairs(a, tf.gather(target_table, i)))
               .prefetch(4))

    model, trainer = build_model(len(classes))
    if args.warm:
        model.set_weights(tf.keras.models.load_model(args.warm, compile=False).get_weights())
    steps = args.steps or max(1, len(train) // BATCH)
    total = steps * args.epochs
    warmup = min(100, total // 4)
    rate = tf.keras.optimizers.schedules.CosineDecay(1e-5, total - warmup, warmup_target=args.lr, warmup_steps=warmup)

    def accuracy(t, q):
        k = len(classes)
        return tf.cast(tf.argmax(t[:, :k], 1) == tf.argmax(q[:, :k], 1), tf.float32)

    trainer.compile(tf.keras.optimizers.AdamW(rate, weight_decay=1e-4), make_loss(len(classes), margin), metrics=[accuracy])
    trainer.fit(batches, steps_per_epoch=steps, epochs=args.epochs, verbose=2)
    model.save(args.out + '.keras')
    Path(args.out + '.json').write_text(
        json.dumps({'classes': classes, 'features': FEATURE_NAMES, 'stages': STAGES}, ensure_ascii=False), encoding='utf-8')


if __name__ == '__main__':
    main()
