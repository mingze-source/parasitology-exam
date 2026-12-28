"""Average the weights of several models that were trained from the same starting point.

    python blend.py out model_a:0.3 model_b:0.35 model_c:0.35
"""
import shutil
import sys

import tensorflow as tf


def main(out, *parts):
    names, shares = zip(*(p.rsplit(':', 1) for p in parts))
    models = [tf.keras.models.load_model(n + '.keras', compile=False) for n in names]
    mixed = [sum(float(s) * w for s, w in zip(shares, layer)) for layer in zip(*(m.get_weights() for m in models))]
    models[0].set_weights(mixed)
    models[0].save(out + '.keras')
    shutil.copy(names[0] + '.json', out + '.json')


if __name__ == '__main__':
    main(*sys.argv[1:])
