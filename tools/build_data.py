"""Build data.js for the draft picker from PokeAPI CSV tables.

Usage: python -I build_data.py <csv_dir> <out_file>
A Pokemon counts as "in Scarlet/Violet" when PokeAPI lists moves for it in
version group 25 (scarlet-violet); that covers Paldea, both DLCs and HOME transfers.
"""
import csv, json, sys, os
from collections import defaultdict

CSV, OUT = sys.argv[1], sys.argv[2]
EN = '9'
SV = '25'

def rows(name):
    with open(os.path.join(CSV, name + '.csv'), encoding='utf-8') as f:
        yield from csv.DictReader(f)

sv_ids = set()
for r in rows('pokemon_moves'):
    if r['version_group_id'] == SV:
        sv_ids.add(r['pokemon_id'])

pokemon = {r['id']: r for r in rows('pokemon')}
species = {r['id']: r for r in rows('pokemon_species')}
species_name = {}
for r in rows('pokemon_species_names'):
    if r['local_language_id'] == EN:
        species_name[r['pokemon_species_id']] = r['name']
types = {r['id']: r['identifier'] for r in rows('types')}
ptypes = defaultdict(list)
for r in rows('pokemon_types'):
    ptypes[r['pokemon_id']].append((int(r['slot']), types[r['type_id']]))
STAT_KEYS = {'1': 'hp', '2': 'atk', '3': 'def', '4': 'spa', '5': 'spd', '6': 'spe'}
pstats = defaultdict(dict)
for r in rows('pokemon_stats'):
    if r['stat_id'] in STAT_KEYS:
        pstats[r['pokemon_id']][STAT_KEYS[r['stat_id']]] = int(r['base_stat'])
pabil = defaultdict(list)
for r in rows('pokemon_abilities'):
    pabil[r['pokemon_id']].append((int(r['slot']), r['ability_id'], r['is_hidden'] == '1'))

# form display names: pokemon id -> default form id -> english pokemon_name
form_of, debut_vg = {}, {}
for r in rows('pokemon_forms'):
    if r['is_default'] == '1':
        form_of[r['pokemon_id']] = r['id']
        debut_vg[r['pokemon_id']] = int(r['introduced_in_version_group_id'])
# PokeAPI files Gen 1 under the Japanese Red/Green; show the worldwide Red/Blue instead
VG_FIX = {28: 1, 29: 1}
form_name = {}
for r in rows('pokemon_form_names'):
    if r['local_language_id'] == EN:
        form_name[r['pokemon_form_id']] = r['pokemon_name'] or r['form_name']

ability_name, ability_short, ability_flavor = {}, {}, {}
for r in rows('ability_names'):
    if r['local_language_id'] == EN:
        ability_name[r['ability_id']] = r['name']
for r in rows('ability_prose'):
    if r['local_language_id'] == EN:
        ability_short[r['ability_id']] = r['short_effect']
for r in rows('ability_flavor_text'):
    if r['language_id'] == EN:
        # keep the newest version group's text
        prev = ability_flavor.get(r['ability_id'])
        if prev is None or int(r['version_group_id']) >= prev[0]:
            ability_flavor[r['ability_id']] = (int(r['version_group_id']), r['flavor_text'])

GEN_REGION = {'1': 'kanto', '2': 'johto', '3': 'hoenn', '4': 'sinnoh', '5': 'unova',
              '6': 'kalos', '7': 'alola', '8': 'galar', '9': 'paldea'}
HISUI_SPECIES = {'899', '900', '901', '902', '903', '904', '905'}  # Wyrdeer..Enamorus
PARADOX = {str(i) for i in list(range(984, 996)) + list(range(1005, 1011)) + list(range(1020, 1024))}
ULTRA_BEAST = {str(i) for i in list(range(793, 800)) + list(range(803, 807))}

# Alternate forms worth listing. Regional forms become their own draft entries;
# the rest are shown as switchable forms of the base entry.
REGIONAL = ('-alola', '-galar', '-hisui', '-paldea')
ALT_FORMS = {
    'deoxys-attack', 'deoxys-defense', 'deoxys-speed', 'shaymin-sky', 'giratina-origin',
    'rotom-heat', 'rotom-wash', 'rotom-frost', 'rotom-fan', 'rotom-mow',
    'tornadus-therian', 'thundurus-therian', 'landorus-therian', 'enamorus-therian',
    'kyurem-black', 'kyurem-white', 'hoopa-unbound', 'oricorio-pom-pom', 'oricorio-pau',
    'oricorio-sensu', 'lycanroc-midnight', 'lycanroc-dusk', 'necrozma-dusk', 'necrozma-dawn',
    'toxtricity-low-key', 'urshifu-rapid-strike', 'calyrex-ice', 'calyrex-shadow',
    'dialga-origin', 'palkia-origin', 'ogerpon-wellspring-mask', 'ogerpon-hearthflame-mask',
    'ogerpon-cornerstone-mask', 'basculin-white-striped', 'basculin-blue-striped',
    'meowstic-female', 'indeedee-female', 'basculegion-female', 'oinkologne-female',
    'zacian-crowned', 'zamazenta-crowned', 'ursaluna-bloodmoon',
}
SEPARATE = {'ursaluna-bloodmoon'}  # different enough to be drafted on its own

def abil_list(pid):
    out = []
    for slot, aid, hidden in sorted(pabil[pid]):
        out.append({'id': int(aid), 'hidden': hidden})
    return out

def build(pid, name):
    p = pokemon[pid]
    return {
        'pid': int(pid),
        'name': name,
        'types': [t for _, t in sorted(ptypes[pid])],
        'stats': pstats[pid],
        'abilities': abil_list(pid),
        'debut': VG_FIX.get(debut_vg.get(pid), debut_vg.get(pid)),
    }

def display_name(pid):
    fid = form_of.get(pid)
    n = form_name.get(fid) if fid else None
    return n or pokemon[pid]['identifier'].replace('-', ' ').title()

# fully-evolved: no SV species evolves from it
sv_species = {pokemon[pid]['species_id'] for pid in sv_ids}
has_child = {species[s]['evolves_from_species_id'] for s in sv_species if species[s]['evolves_from_species_id']}

entries = []
alt_by_species = defaultdict(list)
for pid in sorted(sv_ids, key=int):
    p = pokemon[pid]
    ident = p['identifier']
    sid = p['species_id']
    if p['is_default'] == '1':
        continue
    if ident.endswith(REGIONAL) or ident in SEPARATE or '-paldea-' in ident:
        region = ('alola' if '-alola' in ident else 'galar' if '-galar' in ident else
                  'hisui' if '-hisui' in ident else 'paldea')
        e = build(pid, display_name(pid))
        e.update(sid=int(sid), region=region, regional=True)
        entries.append(e)
    elif ident in ALT_FORMS:
        alt_by_species[sid].append(build(pid, display_name(pid)))

for pid in sorted(sv_ids, key=int):
    p = pokemon[pid]
    if p['is_default'] != '1':
        continue
    sid = p['species_id']
    s = species[sid]
    e = build(pid, species_name.get(sid, p['identifier'].title()))
    region = 'hisui' if sid in HISUI_SPECIES else GEN_REGION[s['generation_id']]
    e.update(sid=int(sid), region=region)
    if alt_by_species.get(sid):
        e['forms'] = alt_by_species[sid]
    entries.append(e)

for e in entries:
    sid = str(e['sid'])
    s = species[sid]
    e['legendary'] = s['is_legendary'] == '1'
    e['mythical'] = s['is_mythical'] == '1'
    e['paradox'] = sid in PARADOX
    e['ultraBeast'] = sid in ULTRA_BEAST
    e['baby'] = s['is_baby'] == '1'
    # regional forms can evolve differently (e.g. Paldean Wooper -> Clodsire); keep it simple
    e['final'] = sid not in has_child
    e['unevolved'] = not s['evolves_from_species_id']
    e['bst'] = sum(e['stats'].values())

# Regional fixes for evolution flags
# Species whose only further evolution belongs to a regional form (Qwilfish -> Overqwil is Hisuian only)
REGIONAL_ONLY_EVO = {'83', '222', '122', '264', '211'}  # Farfetch'd, Corsola, Mr. Mime, Linoone, Qwilfish
for e in entries:
    if str(e['sid']) in REGIONAL_ONLY_EVO and not e.get('regional'):
        e['final'] = True

# PokeAPI has no Sword/Shield DLC debuts; set them by hand (21 = Isle of Armor, 22 = Crown Tundra)
DLC_DEBUT = {'Kubfu': 21, 'Urshifu': 21, 'Galarian Slowbro': 21,
             'Regieleki': 22, 'Regidrago': 22, 'Glastrier': 22, 'Spectrier': 22, 'Calyrex': 22,
             'Galarian Slowking': 22, 'Galarian Articuno': 22, 'Galarian Zapdos': 22, 'Galarian Moltres': 22}
for e in entries:
    if e['name'] in DLC_DEBUT:
        e['debut'] = DLC_DEBUT[e['name']]

entries.sort(key=lambda e: (e['sid'], e.get('regional', False), e['pid']))

used_abilities = set()
for e in entries:
    for a in e['abilities']:
        used_abilities.add(str(a['id']))
    for f in e.get('forms', []):
        for a in f['abilities']:
            used_abilities.add(str(a['id']))

abilities = {}
for aid in sorted(used_abilities, key=int):
    desc = ability_short.get(aid) or (ability_flavor.get(aid) or (0, ''))[1]
    abilities[aid] = {'name': ability_name.get(aid, aid), 'desc': ' '.join(desc.split())}

data = {'source': 'PokeAPI (pokeapi.co), Scarlet/Violet version group', 'pokemon': entries, 'abilities': abilities}
with open(OUT, 'w', encoding='utf-8') as f:
    f.write('window.POKEDATA = ')
    json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    f.write(';\n')

from collections import Counter
print('entries', len(entries), 'abilities', len(abilities))
print(Counter(e['region'] for e in entries))
print('legend', sum(e['legendary'] for e in entries), 'myth', sum(e['mythical'] for e in entries),
      'final', sum(e['final'] for e in entries))
print([e['name'] for e in entries if e.get('regional')])
print([e['name'] for e in entries if e.get('forms')])
print(Counter(e['debut'] for e in entries))
print({e['name']: e['debut'] for e in entries if e['name'] in ('Togepi','Poipole','Wyrdeer','Ogerpon','Meltan','Bloodmoon Ursaluna','Alolan Vulpix','Galarian Articuno','Hisuian Zorua','Paldean Wooper','Pikachu','Munchlax','Rotom','Zarude','Calyrex','Archaludon','Pecharunt','Deoxys','Kubfu','Mimikyu')})
