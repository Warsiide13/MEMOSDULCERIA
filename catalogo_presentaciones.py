import json
import re
from collections import defaultdict
from decimal import Decimal
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parent
VERIFIED_FILE = ROOT / 'presentaciones-verificadas.json'
SUPPLIER = 'https://sdvirgo.com/detalle-producto/'
AMOUNT = r'\d+(?:[.,]\d+)?'
MASS = r'KILOS?|KGS?|GRAMOS?|GMS?|GRS?|G'
VOLUME = r'ML|LTS?|LITROS?|L'
FRACTION = r'(?:\d+-)?\d+/[1-9]\d*'
PACK = re.compile(rf'(?<!\d[.,])(?<!\w)(?P<cartons>\d+)\s*[X×]\s*(?P<quantity>{AMOUNT})(?:\s*(?P<unit>{MASS}|{VOLUME}|PZAS?|PZS?|PIEZAS?))?(?:\s*\+\s*(?P<bonus>\d+)(?:\s*GRATIS)?)?\.?$', re.I)
WEIGHT = re.compile(rf'(?<![\d.,])(?P<amount>{FRACTION}|{AMOUNT})\s*(?P<unit>{MASS})\b', re.I)
LIQUID = re.compile(rf'(?<![\d.,])(?P<amount>{FRACTION}|{AMOUNT})\s*(?P<unit>{VOLUME})\b', re.I)
PIECES = re.compile(r'(?<![\w.,])([1-9]\d*)\s*(?:PZAS?|PZS?|PIEZAS?)\b', re.I)
SINGLE_ARTICLE = re.compile(r'^(?:VELA|PALO PIÑATERO|ESPUMA|GLOBO)\b', re.I)
FIELDS = ('piecesPerPackage', 'netWeightGrams', 'gramsPerPiece', 'declaredWeightGrams', 'weightApproximate', 'netVolumeMl', 'piecesSource', 'weightSource')

PREFIXES = {
    'CHOC': 'chocolate', 'PAL': 'paleta', 'CAR': 'caramelo',
    'CACAH': 'cacahuate', 'GALL': 'galleta', 'GEL': 'gelatina',
}
ABBREVIATIONS = {
    'BLS': 'bolsa', 'CJA': 'caja', 'GDE': 'grande', 'MED': 'mediano',
    'SURT': 'surtido', 'ECON': 'económico', 'EST': 'estuche', 'GNEL': 'a granel',
    'APROX': 'aproximadamente', 'PAQ': 'paquete', 'ALM': 'almendra',
    'MZNA': 'manzana', 'FSA': 'fresa', 'VAI': 'vainilla', 'AVE': 'avellana',
    'NAT': 'natural', 'METALIZ': 'metalizado', 'CONF': 'confitería', 'ESP': 'especial',
    'BCO': 'blanco', 'BCA': 'blanca', 'GIG': 'gigante', 'VITRO': 'vitrolero',
    'SELEC': 'selección', 'CASC': 'cáscara', 'SUGAR FREE': 'sin azúcar',
}
ACCENTS = {
    'AZUCAR': 'azúcar', 'BOMBON': 'bombón', 'CAFE': 'café', 'DECORACION': 'decoración',
    'GALON': 'galón', 'JAPONES': 'japonés', 'LIMON': 'limón', 'MAZAPAN': 'mazapán',
    'MELON': 'melón', 'NUMERO': 'número', 'SANDIA': 'sandía', 'SUPER': 'súper',
    'PALETON': 'paletón', 'TURRON': 'turrón', 'PLATANO': 'plátano',
    'CELOFAN': 'celofán', 'DIVERSION': 'diversión', 'PIÑATERO': 'piñatero',
}
PREFERRED_NAMES = dict((name.upper(), name) for name in (
    'Adams', 'Alteño', 'Amuleto', 'Beny', 'Bimbo', 'Bocadín', 'Bon o Bon', 'Bremen',
    'Cabadas', "Canel's", 'Candy Pop', 'Canasta', 'Carlos V', 'Chilerito', 'Chompys',
    'Coca-Cola', 'Coronado', 'Cortadillo', 'Costa Brava', 'D’Gari', 'De la Rosa',
    'Don Chuy', 'Duvalín', 'Ferrero', 'Ferrero Rocher', 'Gamesa', 'Gustinos',
    "Hershey’s", 'Huichol', 'Indy', 'Kinder', 'Kisses', 'Kit Kat', 'Klass',
    'La Corona', 'Laposse', 'Lorena', 'Lucky Gummys', 'Lucas', 'Mamut',
    'Mars', 'Michel', 'Micho', 'Montes', 'Nestlé', 'Nucita', 'Nutella', 'Nutresa',
    'Oreo', 'Palmex', 'Payaso', 'Pelón', 'Pica Fresa', 'Piko', 'Prisco', 'Pulparindo',
    'Pulparindots', 'Ricolino', 'Rino', 'Rocher', 'Rockaleta', 'Snickers',
    'Sonric’s', 'Splenda', 'Tajín', 'Topete', 'Trident', 'Turín', 'Tutsi Pop',
    'Valentina', 'Vero', 'Víctor', 'Victoria', 'Winis', 'Zumba', 'Giselle', 'Top Tops',
    'Cremino', 'Chutazo', 'Clorets', 'Muibon', 'Joyco', 'LED', 'XL', 'XXL', 'TNA', 'F.S.',
))
PREFERRED_NAMES.update({
    'ALTENO': 'Alteño', 'BOCADIN': 'Bocadín', 'CANELS': "Canel's", 'DGARI': 'D’Gari',
    'DUVALIN': 'Duvalín', 'HERSHEYS': 'Hershey’s', 'LA ROSA': 'De la Rosa',
    'NESTLE': 'Nestlé', 'PELON': 'Pelón', 'SONRICS': 'Sonric’s', 'TAJIN': 'Tajín',
    'TURIN': 'Turín', 'VICTOR': 'Víctor',
})


def word_pattern(words):
    alternatives = '|'.join(re.escape(word) for word in sorted(words, key=len, reverse=True))
    return re.compile(rf'(?<!\w)({alternatives})(?!\w)', re.I)


def replace_words(name, replacements):
    return word_pattern(replacements).sub(lambda match: replacements[match[0].upper()], name)


def polished_name(original, product, pack):
    name = original
    if pack and int(pack['cartons']) == product.get('cartonContent'):
        quantity = decimal_amount(pack['quantity'])
        if is_unit(pack, MASS):
            weight = format(quantity.normalize(), 'f')
            unit = 'kg' if pack['unit'].upper().startswith('K') else 'g'
            before_pack = name[:pack.start()].rstrip()
            if any(match['amount'] == pack['quantity'] and match['unit'][0].upper() == pack['unit'][0].upper() for match in WEIGHT.finditer(before_pack)):
                name = before_pack
            else:
                name = f'{before_pack} {weight} {unit}'
        elif is_unit(pack, VOLUME):
            unit = 'ml' if pack['unit'].lower() == 'ml' else 'L'
            before_pack = name[:pack.start()].rstrip()
            name = before_pack if LIQUID.search(before_pack) else f'{before_pack} {quantity} {unit}'
        elif pack['bonus'] and product.get('piecesPerPackage') == quantity + int(pack['bonus']):
            name = f"{name[:pack.start()].rstrip()}, {quantity} + {pack['bonus']} piezas"
        elif product.get('piecesPerPackage') == quantity or (quantity == 1 and not product.get('piecesPerPackage')):
            name = name[:pack.start()].rstrip()

    name = re.sub(r'^XX\s+(?=(?:PAL|CHOC|CAR)\.)', '', name, flags=re.I)
    for abbreviation, expanded in PREFIXES.items():
        name = re.sub(rf'(?<!\w){abbreviation}(?:\.\s*|(?=\s|$))', f'{expanded} ', name, flags=re.I)
    name = re.sub(r'(?<!\w)CHOC(?=/)', 'chocolate', name, flags=re.I)
    if product['category'] == 'Goma de mascar' or re.search(r'^CH\..*(?:TRIDENT|ADAMS|CANELS|CHICLE|BUBBALOO|ROCKALETA|MOÑO|PASTILLAS)', name, re.I):
        name = re.sub(r'^CH\.\s*', 'chicle ', name, flags=re.I)
    name = re.sub(r'(?<!\w)(C|S|P)/\s*(?=\w)', lambda match: {'C': 'con ', 'S': 'sin ', 'P': 'para '}[match[1].upper()], name, flags=re.I)
    name = re.sub(r'(?<!\w)(GNEL|EST|SURT|MED|GDE|ECON|PAQ|NAT|ALM|CONF|APROX|CASC)\.(?=\s|[A-ZÁÉÍÓÚÑ])', r'\1 ', name, flags=re.I)
    name = replace_words(name, ABBREVIATIONS)
    name = replace_words(name, ACCENTS).lower()
    name = replace_words(name, PREFERRED_NAMES)
    name = re.sub(r'(?<=\d)\s*(kgs?\b|gms?\b|grs?\b|g\b|ml\b|lts?\b|l\b)', lambda match: ' ' + ('kg' if match[1].startswith('kg') else 'ml' if match[1] == 'ml' else 'L' if match[1].startswith('l') else 'g'), name, flags=re.I)
    name = re.sub(r'(?<=\d)\s*[x×]\s*(?=\d)', ' × ', name)
    name = re.sub(r'(?<=\d)\s*(?:pzs?|pzas?)\b', ' piezas', name, flags=re.I)
    name = ' '.join(name.split()).strip(' ,;')
    return name[:1].upper() + name[1:] if name else original


def decimal_amount(value):
    if '/' in value:
        whole, _, fraction = value.rpartition('-')
        numerator, denominator = fraction.split('/')
        return Decimal(whole or 0) + Decimal(numerator) / Decimal(denominator)
    return Decimal(value.replace(',', '.'))


def grams(match, field='amount'):
    value = decimal_amount(match[field])
    return float(value * 1000 if match['unit'].upper().startswith('K') else value)


def is_unit(pack, pattern):
    return pack and pack['unit'] and re.fullmatch(pattern, pack['unit'], re.I)


def apply_presentations(products):
    verified = json.loads(VERIFIED_FILE.read_text(encoding='utf-8'))
    by_name = defaultdict(list)
    for product in products:
        original = product.get('sourceName', product['name'])
        product['sourceName'] = original
        source = SUPPLIER + product['id']
        for field in FIELDS:
            product.pop(field, None)
        pack = PACK.search(original)
        matches_carton = pack and int(pack['cartons']) == product.get('cartonContent')
        explicitly_weighted = is_unit(pack, MASS)
        explicitly_volume = is_unit(pack, VOLUME)
        pieces_match = list(PIECES.finditer(original))
        if len(pieces_match) == 1 and not re.search(r'\d\s*[X×]\s*$', original[:pieces_match[0].start()], re.I):
            product['piecesPerPackage'] = int(pieces_match[0][1])
        elif matches_carton and not explicitly_weighted and not explicitly_volume and 'KILOS' not in product.get('supplierUnits', ''):
            count = decimal_amount(pack['quantity'])
            count_is_pieces = pack['unit'] or (count == product.get('packageContent') and (count > 1 or SINGLE_ARTICLE.search(original)))
            if count > 0 and count % 1 == 0 and count_is_pieces:
                product['piecesPerPackage'] = int(count) + int(pack['bonus'] or 0)
        if 'piecesPerPackage' in product:
            product['piecesSource'] = source

        weights = list(WEIGHT.finditer(original))
        if matches_carton and explicitly_weighted and len({grams(entry) for entry in weights}) <= 1:
            # A weight in the second part of the carton code is the retail package weight.
            product['netWeightGrams'] = grams(pack, 'quantity')
        elif len(weights) == 1:
            weight = grams(weights[0])
            following = original[weights[0].end():]
            if re.match(r'\s*(?:C\s*/\s*U\b|CADA\b|POR PIEZA\b)', following, re.I):
                product['gramsPerPiece'] = weight
            elif ((matches_carton and decimal_amount(pack['quantity']) == 1 and not explicitly_weighted)
                  or re.match(r'\s*(?:NETO\b|APROX\b)', following, re.I)
                  or re.search(r'\b(?:NETO|NET\.)\s*$', original[:weights[0].start()], re.I)):
                product['netWeightGrams'] = weight
            else:
                product['declaredWeightGrams'] = weight

        volumes = list(LIQUID.finditer(original))
        volume_values = {float(decimal_amount(match['amount']) * (1 if match['unit'].upper() == 'ML' else 1000)) for match in volumes}
        if len(volume_values) == 1 and (explicitly_volume or not product.get('piecesPerPackage') or product['piecesPerPackage'] == 1):
            product['netVolumeMl'] = volume_values.pop()

        if any(key in product for key in ('netWeightGrams', 'gramsPerPiece', 'declaredWeightGrams', 'netVolumeMl')):
            product['weightSource'] = source
            if re.search(r'\bAPROX\b', original, re.I):
                product['weightApproximate'] = True

        evidence = verified.get(product['id'], {})
        if evidence.get('weightSource'):
            # Keep the verified measurements together when sources describe different versions.
            for field in ('netWeightGrams', 'gramsPerPiece', 'declaredWeightGrams', 'weightApproximate', 'netVolumeMl'):
                product.pop(field, None)
        product.update((key, value) for key, value in evidence.items() if key in FIELDS)
        if product.get('gramsPerPiece') and product.get('piecesPerPackage') and not product.get('netWeightGrams'):
            product['netWeightGrams'] = float(Decimal(str(product['gramsPerPiece'])) * product['piecesPerPackage'])
        product['name'] = evidence.get('name') or polished_name(original, product, pack)
        by_name[product['name'].casefold()].append(product)

    # Keep the original package notation for variants that otherwise share a name.
    for variants in by_name.values():
        if len({product['sourceName'].casefold() for product in variants}) > 1:
            for product in variants:
                product['name'] = polished_name(product['sourceName'], product, None)


def update_workbook(products, workbook):
    sheet = 'xl/worksheets/sheet1.xml'
    ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
    ET.register_namespace('', ns)

    def tag(name):
        return f'{{{ns}}}{name}'

    def set_text(cell, value):
        ET.SubElement(ET.SubElement(cell, tag('is')), tag('t')).text = value

    columns = [
        ('E', 'Piezas por paquete', 'piecesPerPackage', 21),
        ('F', 'Peso neto por paquete (g)', 'netWeightGrams', 27),
        ('G', 'Peso por pieza (g)', 'gramsPerPiece', 21),
        ('H', 'Peso indicado sin desglose (g)', 'declaredWeightGrams', 31),
        ('I', 'Peso aproximado', 'weightApproximate', 18),
        ('J', 'Fuente de piezas', 'piecesSource', 55),
        ('K', 'Fuente de peso o volumen', 'weightSource', 55),
        ('L', 'Volumen por paquete (ml)', 'netVolumeMl', 27),
    ]
    pending = workbook.with_suffix('.tmp')
    indexed = {product['id']: product for product in products}
    with ZipFile(workbook) as original:
        xml = ET.fromstring(original.read(sheet))
        rows = xml.find(tag('sheetData'))
        for row in rows:
            row_number = row.get('r')
            for cell in list(row):
                if re.fullmatch(r'[E-L]\d+', cell.get('r', '')):
                    row.remove(cell)
            is_header = row_number == '1'
            if not is_header:
                identity = row.find(f"{tag('c')}[@r='D{row_number}']/{tag('is')}/{tag('t')}").text
                product = indexed[identity]
                row.find(f"{tag('c')}[@r='A{row_number}']/{tag('is')}/{tag('t')}").text = product['name']
            for letter, heading, field, _ in columns:
                value = heading if is_header else product.get(field)
                if value is None:
                    continue
                if value is True:
                    value = 'Sí'
                cell = ET.SubElement(row, tag('c'), {'r': letter + row_number, 's': '1' if is_header else '0'})
                if isinstance(value, str):
                    cell.set('t', 'inlineStr')
                    set_text(cell, value)
                else:
                    ET.SubElement(cell, tag('v')).text = str(value)

        widths = xml.find(tag('cols'))
        for column in list(widths):
            if 5 <= int(column.get('min')) <= 12:
                widths.remove(column)
        for index, (_, _, _, width) in enumerate(columns, 5):
            ET.SubElement(widths, tag('col'), {'min': str(index), 'max': str(index), 'width': str(width), 'customWidth': '1'})
        area = f'A1:L{rows[-1].get("r")}'
        xml.find(tag('dimension')).set('ref', area)
        xml.find(tag('autoFilter')).set('ref', area)
        with ZipFile(pending, 'w') as output:
            for entry in original.infolist():
                data = ET.tostring(xml, encoding='utf-8', xml_declaration=True) if entry.filename == sheet else original.read(entry)
                output.writestr(entry, data)
    pending.replace(workbook)
