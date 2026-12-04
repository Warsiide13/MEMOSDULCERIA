import argparse
import hashlib
import json
import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal
from html import unescape
from itertools import chain
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from urllib.request import Request, urlopen

from catalogo_presentaciones import apply_presentations, update_workbook


BASE = 'https://sdvirgo.com/'
ROOT = Path(__file__).resolve().parent
CATALOG = 'productos/TODOS'
CATALOG_FILE = ROOT / 'catalogo.txt'
WORKBOOK_FILE = ROOT / 'catalogo-dulce-antojo.xlsx'
PAGE_END = b'End of PAGINACION DE LOS PRODUCTOS'
DETAIL_END = b'End of DESCRIPCION'
CATEGORIES = {
    'BOTANAS': 'Botanas',
    'CARAMELO': 'Caramelos',
    'CHOCOLATE': 'Chocolates',
    'DULCES-TIPICOS': 'Dulces típicos',
    'GALLETAS': 'Galletas',
    'GOMA-DE-MASCAR': 'Goma de mascar',
    'GRENETINA': 'Grenetina',
    'MALVAVISCO': 'Malvaviscos',
    'OTROS': 'Otros',
    'PALETAS': 'Paletas',
    'PULPA': 'Pulpa',
}
CACHE = None


def download(path, marker):
    url = urljoin(BASE, path)
    if urlsplit(url).netloc != urlsplit(BASE).netloc:
        raise ValueError(f'URL fuera del catálogo: {url}')
    cached = CACHE / hashlib.sha256(url.encode()).hexdigest() if CACHE else None
    if cached and cached.exists():
        data = cached.read_bytes()
        if marker in data:
            return data.decode('utf-8')
    for attempt in range(6):
        try:
            address = url if attempt % 2 == 0 else url.replace('https:', 'http:', 1)
            request = Request(address, headers={'User-Agent': 'Mozilla/5.0', 'Connection': 'close'})
            with urlopen(request, timeout=8) as response:
                data = bytearray()
                while chunk := response.read1(8192):
                    data.extend(chunk)
                    if marker in data:
                        if cached:
                            cached.write_bytes(data)
                        return data.decode('utf-8')
                raise ValueError(f'Respuesta incompleta de {url}')
        except (OSError, ValueError) as error:
            if attempt == 5:
                raise ValueError(f'{path}: {error}') from error
            time.sleep(1)


def clean(value):
    return ' '.join(unescape(value).split())


def card_ids(html):
    return set(re.findall(r'/detalle-producto/(\d+)', html))


def page_count(html):
    return max(map(int, re.findall(r'id="item(\d+)"', html)), default=1)


def catalog_image(path):
    source = urlsplit(urljoin(BASE, clean(path)))
    if source.netloc != urlsplit(BASE).netloc or not re.fullmatch(r'/img/productos/\d+\.jpg', source.path):
        return None
    return urljoin(BASE, source.path)


def from_card(html):
    title = re.search(r'<h3 class="title"><a[^>]+/detalle-producto/(\d+)"[^>]*>(.*?)</a>', html, re.S)
    price = re.search(r'<div class="price">\s*\$\s*([\d,.]+)', html)
    add = re.search(r'<a class="main_btn agregarCarrito"[^>]+>', html)
    photo = re.search(r'<img class="pic-1" src="([^"]+)"', html)
    unit = re.search(r'id="sel1" value="([^"]+)"', html)
    if not title or not price:
        raise ValueError('Tarjeta de Virgo sin título o precio')
    attributes = dict(re.findall(r'\s(\w+)="([^"]*)"', add[0])) if add else {}
    name = clean(attributes.get('titulo') or title[2])
    category = attributes.get('tipo', '').replace(' ', '-')
    return {
        'id': title[1],
        'name': name,
        'category': CATEGORIES.get(category),
        'price': float(Decimal(price[1].replace(',', ''))),
        'available': bool(add),
        'unit': clean(unit[1]) if unit else None,
        'image': catalog_image(photo[1]) if photo else None,
    }


def detail_name(product):
    html = download(f'detalle-producto/{product["id"]}', b'precioDetalle')
    title = re.search(r'<h3 class="title">(.*?)</h3>', html, re.S)
    if not title:
        raise ValueError(f'Ficha sin título completo: {product["id"]}')
    product['name'] = clean(title[1])


def product_details(product):
    html = download(f'detalle-producto/{product["id"]}', DETAIL_END).split(DETAIL_END.decode(), 1)[0]
    code = re.search(r'\bclaveProducto="([^"]+)"', html, re.I)
    brand = re.search(r'<strong>\s*Marca\s*:\s*</strong>\s*([^<]+)', html, re.I)
    details = {'sku': clean(code[1]) if code else None}
    units = re.search(r'Unidades del producto:\s*</strong>\s*([^<]+)', html, re.I)
    if units:
        details['supplierUnits'] = clean(units[1])
    if brand:
        details['brand'] = clean(brand[1]).replace('\xa0', '').strip()
    for label, field in [('Paquete', 'packageContent'), ('Carton', 'cartonContent')]:
        match = re.search(rf'Contenido del {label}:\s*</strong>\s*(?:&nbsp;\s*)?([\d.]+)', html, re.I)
        count = float(match[1]) if match else 0
        details[field] = count if count > 0 else None
    return details


def enrich_catalog(products):
    available = [product for product in products if product['available']]

    def enrich(product):
        try:
            details = product_details(product)
        except (OSError, ValueError) as error:
            return str(error)
        for key, value in details.items():
            if value is not None:
                product[key] = value
            elif key != 'sku':
                product.pop(key, None)
        return None

    with ThreadPoolExecutor(max_workers=8) as pool:
        for index, error in enumerate(pool.map(enrich, available), 1):
            if error:
                print(error, file=sys.stderr, flush=True)
            if index % 100 == 0 or index == len(available):
                print(f'{index} de {len(available)} fichas de productos disponibles revisadas.', flush=True)


def read_page(path):
    return download(path, PAGE_END)


def write_text(output, text):
    pending = output.with_suffix('.tmp')
    pending.write_text(text, encoding='utf-8')
    pending.replace(output)


def write_local_catalog():
    data = CATALOG_FILE.read_text(encoding='utf-8-sig')
    json.loads(data)
    header = '// Generado desde catalogo.txt para abrir index.html sin un servidor.\n'
    write_text(ROOT / 'catalogo-local.js', f'{header}window.catalogoLocal = {data.rstrip()};\n')


def save_catalog(products):
    apply_presentations(products)
    data = ',\n'.join(json.dumps(product, ensure_ascii=False, separators=(',', ':')) for product in products)
    write_text(CATALOG_FILE, f'[\n{data}\n]\n')
    write_local_catalog()


def main():
    first = read_page(CATALOG)
    last_page = page_count(first)
    with ThreadPoolExecutor(max_workers=8) as pool:
        products = []
        other_pages = pool.map(read_page, (f'{CATALOG}/{i}' for i in range(2, last_page + 1)))
        for number, html in enumerate(chain([first], other_pages), 1):
            cards = re.split(r'<div class="product-grid">', html)[1:]
            if not cards or (number < last_page and len(cards) != 12):
                raise ValueError(f'Página {number} incompleta: {len(cards)} productos')
            products.extend(map(from_card, cards))
            if number % 30 == 0:
                print(f'{number} de {last_page} páginas leídas.', flush=True)
        by_id = {product['id']: product for product in products}
        if len(by_id) != len(products):
            raise ValueError('El catálogo cambió durante la importación y contiene productos repetidos')
        print(f'{len(products)} productos en {last_page} páginas.', flush=True)

        category_urls = [f'productos/{category}' for category in CATEGORIES]
        category_pages = list(pool.map(read_page, category_urls))
        remaining = []
        for category, path, html in zip(CATEGORIES, category_urls, category_pages):
            for product_id in card_ids(html) & by_id.keys():
                by_id[product_id]['category'] = CATEGORIES[category]
            remaining.extend((category, f'{path}/{i}') for i in range(2, page_count(html) + 1))
        for (category, _), html in zip(remaining, pool.map(read_page, (path for _, path in remaining))):
            for product_id in card_ids(html) & by_id.keys():
                by_id[product_id]['category'] = CATEGORIES[category]

        incomplete = [product for product in products if product['name'].endswith('...')]
        print(f'Consultando el nombre completo de {len(incomplete)} fichas.', flush=True)
        list(pool.map(detail_name, incomplete))

    for product in products:
        product['category'] = product['category'] or 'Otros'

    enrich_catalog(products)
    save_catalog(products)
    print(f'Catálogo guardado en {CATALOG_FILE.name}.', flush=True)


if __name__ == '__main__':
    try:
        parser = argparse.ArgumentParser(description='Importa el catálogo público de Virgo a catalogo.txt.')
        parser.add_argument('--cache-dir', type=Path, help='Reutiliza páginas ya descargadas en una importación interrumpida.')
        mode = parser.add_mutually_exclusive_group()
        mode.add_argument('--solo-copia-local', action='store_true', help='Actualiza la vista local con el contenido actual de catalogo.txt.')
        mode.add_argument('--actualizar-detalles', action='store_true', help='Completa las fichas disponibles sin actualizar sus precios ni existencias.')
        mode.add_argument('--actualizar-presentaciones', action='store_true', help='Normaliza los nombres y sincroniza las medidas del catálogo con el Excel.')
        options = parser.parse_args()
        CACHE = options.cache_dir
        if CACHE:
            CACHE.mkdir(parents=True, exist_ok=True)
        if options.solo_copia_local:
            write_local_catalog()
        elif options.actualizar_detalles:
            products = json.loads(CATALOG_FILE.read_text(encoding='utf-8-sig'))
            enrich_catalog(products)
            save_catalog(products)
        elif options.actualizar_presentaciones:
            products = json.loads(CATALOG_FILE.read_text(encoding='utf-8-sig'))
            save_catalog(products)
            update_workbook(products, WORKBOOK_FILE)
        else:
            main()
    except (OSError, ValueError) as error:
        sys.exit(str(error))
