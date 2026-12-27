"""Pictures for the life-cycle steps in fill_gaps_data.LIFE.

One string per chain, one item per step:  zone picture[+stage][!mark]
  zone     h 人體  w 水中  s 土壤、外界  v 病媒體內  a 動物宿主
  picture  src/assets/life/life-<picture>.webp    stage  src/assets/life/stage-<stage>.webp
  mark     i 感染期  d 診斷期  p 主要病變
A leading ~ means the last step leads back to the first one.
"""

_GUT = '~h salad+{c}!i | h smallgut+{t} | h colon+{t} | s toilet+{c}!d'
_AMOEBA = {k: [_GUT.format(c=c, t='amoeba')] for k, c in (('e-coli', 'cyst8'), ('e-hartmanni', 'cyst4'), ('endolimax-nana', 'cyst4'), ('iodamoeba', 'cyst1'))}
_MALARIA = '~v mosquito+sporozoite!i | h liver+schizont | h blood+rbc-single!d | h blood+rbc-schizont!d | h blood+gametocyte!d | v mosquito+gamete | v mosquito+oocyst-round-raw'
_MALARIA_ROUND = _MALARIA.replace('gametocyte', 'gametocyte-round')
_RELAPSE = 'h liver+hypnozoite | h liver+schizont | h blood+rbc-single!p'


def _filaria(vector, blood, adult, mf='mf'):
    return [f'~v {vector}+{mf} | v {vector}+l3!i | h cut+l3 | h {adult}+{blood}!d']


SCENES = {
    't-brucei': ['~h cut+tryp!i | h blood+tryp!d | h brain+tryp!p | v tsetse+tryp-short | v tsetse+tryp | v tsetse+epimast | v tsetse+tryp-short!i'],
    't-cruzi': ['~h eye+tryp!i | h heart+amast!p | h blood+tryp!d | v kissingbug+tryp | v kissingbug+epimast | v kissingbug+tryp!i'],
    'leishmania': ['~h cut+promast!i | h body+amast | h body+amast!d | v sandfly+amast | v sandfly+promast | v sandfly+promast!i'],
    **_AMOEBA,
    'e-histolytica': ['~h salad+cyst4!i | h smallgut+amoeba | h colon+amoeba!d | s toilet+cyst4!d', 'h colon+amoeba!p | h blood+amoeba | h liver+amoeba!p'],
    'blastocystis': ['~h salad+cyst-vacuole!i | h colon+cyst-vacuole!d | s toilet+cyst-vacuole!d'],
    'e-gingivalis': ['h couple+amoeba!i | h mouth+amoeba!d | h mouth+amoeba'],
    'naegleria': ['w water+amoeba | h nose+amoeba!i | h nose+amoeba | h brain+amoeba!p', 'w water+amoeba | w water+biflagellate | w water+cyst-plain'],
    'acanthamoeba': ['h lens+cyst-double!i | h eye+amoeba!p | h eye+cyst-double!d', 'h cut+amoeba!i | h blood+amoeba | h brain+cyst-double!p'],
    'balamuthia': ['h cut+amoeba!i | h blood+amoeba | h brain+cyst-double!p'],
    'giardia': ['~h drink-clean+cyst-giardia!i | h smallgut+giardia | h smallgut+giardia!p | s toilet+cyst-giardia!d'],
    'chilomastix': ['~h salad+cyst-lemon!i | h colon+chilomastix | s toilet+cyst-lemon!d'],
    'dientamoeba': ['h hand+egg-pinworm!i | h colon+amoeba | s toilet+amoeba!d'],
    't-vaginalis': ['~h couple+trichomonas!i | h uro+trichomonas!d | h uro+trichomonas!p | h couple+trichomonas'],
    'trichomonads-np': ['h couple+trichomonas | h mouth+trichomonas!d | h colon+trichomonas'],
    'balantidium': ['~h salad+cyst-ciliate!i | h smallgut+ciliate | h colon+ciliate!d | h colon+ciliate!p | s toilet+cyst-ciliate!d'],
    'cystoisospora': ['~h salad+oocyst-2x4!i | h smallgut+sporozoite | h smallgut+schizont!p | s toilet+oocyst-raw!d | s soil+oocyst-2x4!i'],
    'cryptosporidium': ['~h drink-clean+oocyst-4!i | h smallgut+sporozoite | h smallgut+schizont!p | s toilet+oocyst-4!d', '~h smallgut+oocyst-4 | h smallgut+sporozoite | h smallgut+schizont!p'],
    'cyclospora': ['~h salad+oocyst-2x2!i | h smallgut+schizont!p | s toilet+oocyst-round-raw!d | s soil+oocyst-2x2!i'],
    'toxoplasma': ['a cat+gamete | s dung+oocyst-round-raw | s soil+oocyst-2x4!i', 'h meat+tissue-cyst!i | h body+tachyzoite!d | h brain+tissue-cyst!p', 'h pregnant+tachyzoite | h pregnant+tachyzoite!p'],
    'sarcocystis': ['h meat+sarcocyst!i | h smallgut+gamete | s toilet+oocyst-2x4!d', 'h salad+oocyst-4!i | h blood+schizont | h muscle+sarcocyst!d'],
    'babesia': ['v tick+sporozoite!i | h blood+rbc-single!d | h blood+rbc!d | h blood+rbc-single!p'],
    'microsporidia': ['~s soil+spore!i | h body+spore | h body+spore | h body+schizont!p | h body+spore!d'],
    'p-falciparum': [_MALARIA], 'p-malariae': [_MALARIA_ROUND], 'p-knowlesi': [_MALARIA_ROUND], 'p-vivax': [_MALARIA_ROUND, _RELAPSE], 'p-ovale': [_MALARIA_ROUND, _RELAPSE],
    # ---- 吸蟲
    'paragonimus': ['~s toilet+egg-operculum!d | w water+miracidium | w conesnail+cercaria | w crab+metacercaria!i | h crabdish+metacercaria | h body+fluke | h lung+fluke!p'],
    'schistosoma': ['~s toilet+egg-mansoni!d | w water+miracidium | w ramshorn+sporocyst | w water+cercaria-fork!i | h foot-water+cercaria-fork | h heart+schisto | h liver+schisto | h blood+egg-mansoni!p'],
    'clonorchis': ['~s toilet+egg-clonorchis!d | w snail+cercaria | w fish+metacercaria!i | h sashimi+metacercaria | h liver+fluke!p'],
    'fasciola': ['~s dung+egg-operculum!d | w conesnail+cercaria | w cress+metacercaria!i | h smallgut+metacercaria | h liver+fluke!p | h liver+egg-operculum'],
    'fasciolopsis': ['~s toilet+egg-operculum!d | w ramshorn+cercaria | w plant+metacercaria!i | h mouth+metacercaria | h smallgut+fluke!p'],
    'heterophyids': ['~s toilet+egg-clonorchis!d | w conesnail+cercaria | w fish+metacercaria!i | h sashimi+metacercaria | h smallgut+fluke!p'],
    'echinostoma': ['~s toilet+egg-operculum!d | w snail+cercaria | w frog+metacercaria!i | h mouth+metacercaria | h smallgut+fluke!p'],
    # ---- 絛蟲
    'diphyllobothrium': ['~w water+egg-operculum!d | w copepod+procercoid | w fish+sparganum!i | h sashimi+sparganum | h smallgut+fishtape!p'],
    'taenia': ['~a pig+egg-taenia | a muscle+cysticercus!i | h meat+cysticercus | h smallgut+tapeworm!d', 'h salad+egg-taenia!i | h blood+hexacanth | h brain+cysticercus!p'],
    'spirometra': ['~a cat+fishtape | w copepod+procercoid!i | w frog+sparganum!i', 'h drink+procercoid!i | h subskin+sparganum!p | h eye+sparganum!p'],
    'echinococcus': ['~a dog+tapeworm-small | a sheep+hydatid | a dog+hydatid!i', 'h hand+egg-taenia!i | h blood+hexacanth | h liver+hydatid!p'],
    'h-nana': ['~h salad+egg-nana!i | h smallgut+tapeworm!p | s toilet+egg-nana!d', '~h smallgut+egg-nana | h smallgut+tapeworm!p'],
    'h-diminuta': ['~a rat+egg-diminuta | v beetle+cysticercoid!i | h grain+cysticercoid | h smallgut+tapeworm!d'],
    'dipylidium': ['~a dog+egg-packet!d | v flea+cysticercoid!i | h mouth+cysticercoid | h smallgut+tapeworm!p'],
    # ---- 腸道線蟲
    'enterobius': ['~h hand+egg-pinworm!i | h colon+adult | h anus+adult!d | s bed+egg-pinworm!i', '~h anus+egg-pinworm | h hand+egg-pinworm!i | h mouth+egg-pinworm', 'h anus+egg-pinworm | h colon+rhab'],
    'ascaris': ['~s soil+egg-larva!i | h smallgut+rhab | h liver+l3 | h lung+l3!p | h smallgut+adult!d'],
    'hookworm': ['~s soil+egg-hookworm!d | s soil+filaform!i | h foot+filaform | h lung+filaform | h smallgut+hookadult!p', 'h pregnant+filaform | h smallgut+hookadult!p'],
    'trichostrongylus': ['~s dung+egg-hookworm!d | s soil+filaform!i | h salad+filaform | h smallgut+adult!p'],
    'trichuris': ['~s soil+egg-trichuris!i | h smallgut+rhab | h colon+whipworm | h colon+whipworm!p'],
    'strongyloides': ['~s toilet+rhab!d | s soil+filaform!i | h lung+filaform | h smallgut+adult!p', 's soil+adult | s soil+egg-hookworm | s soil+filaform!i', '~h colon+filaform!i | h anus+filaform | h body+filaform!p'],
    'c-philippinensis': ['~w water+egg-trichuris!d | w fish+rhab!i | h sashimi+rhab | h smallgut+adult!p', '~h smallgut+egg-larva | h smallgut+rhab | h smallgut+adult!p'],
    'c-hepatica': ['h salad+egg-trichuris!i | h liver+adult!p | h liver+egg-trichuris!d', 'h meat+egg-trichuris | h smallgut+egg-trichuris | s toilet+egg-trichuris'],
    'anisakis': ['a whale+adult | w sea+egg-larva | w krill+l3 | w seafish+l3!i | h stomach+l3!p'],
    # ---- 組織與血液線蟲
    'trichinella': ['h meat+encysted!i | h stomach+l3 | h smallgut+adult | h smallgut+rhab | h muscle+encysted!d'],
    'toxocara': ['a dog+adult | s dung+egg-ascaris | s soil+egg-larva!i', 'h hand+egg-larva!i | h smallgut+rhab | h eye+l3!p'],
    'angiostrongylus': ['~a rat+adult | s dung+rhab | s slug+l3!i | a rat+l3', 'h salad+l3!i | h brain+l3!p | h brain+l3'],
    'gnathostoma': ['~a cat+adult | w copepod+rhab | w frog+l3!i | a cat+l3', 'h sashimi+l3!i | h subskin+l3!p | h body+l3'],
    'dracunculus': ['~h drink+l3!i | h body+adult | h foot-blister+adult!d | w water+rhab | w copepod+l3!i'],
    'wuchereria': _filaria('mosquito', 'mf', 'lymph'), 'brugia': _filaria('mosquito', 'mf', 'lymph'), 'loa': _filaria('deerfly', 'adult', 'eye'),
    'onchocerca': _filaria('blackfly', 'mf-bare', 'subskin', 'mf-bare'), 'mansonella': _filaria('midge', 'mf-bare', 'subskin', 'mf-bare'),
    'dirofilaria': ['~v mosquito+mf-bare | v mosquito+l3!i | a dog+l3 | a dog+adult', 'h cut+l3!i | h body+l3 | h lung+l3!p'],
    # ---- 節肢動物
    'mosquito': ['~w water+egg-insect | w water+wriggler | w water+tumbler | s mosquito'],
    'ceratopogonidae': ['~s soil+egg-insect | s soil+maggot | s soil+pupa | s midge'],
    'simuliidae': ['~w stream+egg-insect | w stream+maggot | w stream+pupa | s blackfly'],
    'phlebotomus': ['~s soil+egg-insect | s soil+maggot | s soil+pupa | s sandfly'],
    'tabanidae': ['~s soil+egg-insect | s soil+maggot | s soil+pupa | s deerfly'],
    'flies': ['~s dung+egg-insect | s dung+maggot | s soil+pupa | s housefly', '~s soil+maggot | s soil+pupa | s tsetse'],
    'reduviid': ['~s wall+egg-insect | s kissingbug | s kissingbug'],
    'flea': ['~s soil+egg-insect | s soil+maggot | s soil+pupa | a flea', 'h foot+flea-in | h subskin+flea-in'],
    'lice': ['~h hair+nit | h louse | h louse'],
    'tick': ['~s soil+egg-insect | a chigger | a tick | a tick', '~s soil+egg-insect | a chigger | a tick | a tick'],
    'mite': ['~s soil+egg-insect | a chigger!i | s mite | s mite', 'h hand-plain+mite-in | h subskin+tunnel!p | h couple+mite-in!i'],
}


def scenes(species):
    out = []
    for chain in SCENES[species]:
        steps = []
        for item in chain.lstrip('~').split('|'):
            zone, rest = item.split()
            rest, _, mark = rest.partition('!')
            pic, _, stage = rest.partition('+')
            steps.append({'zone': zone, 'pic': pic, **({'stage': stage} if stage else {}), **({'mark': mark} if mark else {})})
        out.append({'loop': chain.startswith('~'), 'steps': steps})
    return out


if __name__ == '__main__':   # the pictures in use, for scripts/draw/make.sh
    used = {n for sid in SCENES for c in scenes(sid) for s in c['steps'] for n in ('life-' + s['pic'], 'stage-' + s['stage'] if 'stage' in s else None) if n}
    print(*sorted(used))
