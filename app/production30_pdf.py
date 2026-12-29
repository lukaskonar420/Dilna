"""Printable A4 documents drawn by a private Qt paint device on the export worker."""
import hashlib
import os
from pathlib import Path
from threading import current_thread, main_thread

from PySide6.QtCore import QBuffer, QIODevice, QMarginsF, QPointF, QRectF, Qt
from PySide6.QtGui import (QColor, QFont, QFontDatabase, QGuiApplication, QPageLayout, QPageSize,
                           QPainter, QPdfWriter, QPen, QPolygonF)

from production31_purchases import LABELS, is_rod
from production32_setup import BASIS_NAMES
from production30_geometry import (EDGE_OPS, KINDS, axes, corner_radius, dimensions, direction,
                                   edge_line, outline, path, tape_type, views)


INK = '#17364A'
MUTED = '#486272'
ACCENT = '#046963'
AMBER = '#B65C0D'
LINE = '#B9C9CF'
PALE = '#EDF4F6'
WHITE = '#FFFFFF'
PREVIEW = 'NÁHLED – NEVYRÁBĚT'
ORIGIN = {'x': 'od levé', 'y': 'od zadní', 'z': 'od spodní'}
EDGE_NAMES = {'x': 'levá', 'y': 'zadní', 'z': 'spodní'}
TOWARDS = {'x': 'vpravo', 'y': 'k čelu', 'z': 'nahoru'}
SIDES = {'x-': 'Levá', 'x+': 'Pravá', 'y-': 'Zadní', 'y+': 'Přední',
         'z-': 'Spodní', 'z+': 'Horní'}


def _n(value):
    return f'{value:.4f}'.rstrip('0').rstrip('.').replace('.', ',')


def _size(*dims):
    return ' × '.join(map(_n, dims))


def _split(rows, count):
    for i in range(0, len(rows), count):
        yield rows[i:i+count]


class Paper:
    """900 × 1320 drawing units inside the printer-safe area of a portrait A4."""
    def __init__(self, data, title):
        self.data = data
        self.preview = data['profile'].get('mode') == 'preview'
        self.revision = str(data.get('revision', ''))
        self.job = str(data.get('jobId', ''))
        self.check_id = (self.job+' / '+self.revision).strip(' /')
        limits = {}
        for part in data['parts']:
            x0, x1 = part['x'], part['x'] + part['w']
            a, b = limits.get(part['productId'], (x0, x1))
            limits[part['productId']] = min(x0, a), max(x1, b)
        self.midpoints = {k: (a+b)/2 for k, (a, b) in limits.items()}
        self.buffer = QBuffer()
        self.buffer.open(QIODevice.WriteOnly)
        self.writer = QPdfWriter(self.buffer)
        self.writer.setTitle(f"{data['name']} • {title}")
        self.writer.setCreator('Dílna 3.2.0')
        self.writer.setPageLayout(QPageLayout(QPageSize(QPageSize.A4), QPageLayout.Portrait,
                                              QMarginsF(12, 12, 12, 12), QPageLayout.Millimeter))
        self.writer.setResolution(254)
        self.p = QPainter(self.writer)
        if not self.p.isActive():
            raise ValueError('Nelze zahájit tisk PDF.')
        self.p.setRenderHint(QPainter.Antialiasing)
        self.p.scale(min(self.writer.width()/900, self.writer.height()/1320),
                     min(self.writer.width()/900, self.writer.height()/1320))
        self.page = 0
        self.fonts = {}

    def place(self, part):
        offset = part['x'] + part['w']/2 - self.midpoints[part['productId']]
        side = 'střed' if abs(offset) < 0.001 else 'vlevo' if offset < 0 else 'vpravo'
        if part.get('angle') or self.data.get('scope', {}).get('partial'):
            side = 'poloha v sestavě'
        return f"{side} · X {_n(part['x'])}"

    def text(self, x, y, w, text, size=16, color=INK, bold=False, align='left'):
        text = ' '.join(str(text).split())
        if not text or w < 1:
            return
        height = size*1.65
        minimum = min(size, 14)
        while True:
            if (size, bold) not in self.fonts:
                font = QFont('Segoe UI')
                font.setPixelSize(size)
                font.setBold(bold)
                self.fonts[size, bold] = font
            self.p.setFont(self.fonts[size, bold])
            metrics = self.p.fontMetrics()
            if metrics.horizontalAdvance(text) <= w-2:
                break
            if size <= minimum:
                text = metrics.elidedText(text, Qt.ElideRight, max(0, int(w-2)))
                break
            size -= 1
        self.p.setPen(QColor(color))
        flags = {'left': Qt.AlignLeft, 'right': Qt.AlignRight, 'center': Qt.AlignHCenter}
        self.p.drawText(QRectF(x, y-height/2, w, height), Qt.AlignVCenter | flags[align], text)

    def line(self, x, y, u, v, color=LINE, weight=1):
        self.p.setPen(QPen(QColor(color), weight))
        self.p.drawLine(QPointF(x, y), QPointF(u, v))

    def rect(self, x, y, w, h, fill=PALE, border=None):
        rect = QRectF(x, y, w, h)
        self.p.fillRect(rect, QColor(fill))
        if border:
            self.p.setPen(QPen(QColor(border), 1))
            self.p.setBrush(Qt.NoBrush)
            self.p.drawRect(rect)

    def new(self, title='', section=''):
        if self.page and not self.writer.newPage():
            raise ValueError('Nepodařilo se vytvořit stránku PDF.')
        self.page += 1
        if not title:
            return
        self.rect(0, 0, 7, 67, AMBER)
        self.text(24, 10, 620, PREVIEW if self.preview else self.data['name'], 17,
                  AMBER if self.preview else MUTED, self.preview)
        self.text(24, 47, 675, title, 30, INK, True)
        self.text(701, 12, 198, 'DÍLNA   /   3.2.0', 18, INK, True, 'right')
        self.text(701, 50, 198, section, 16, ACCENT, True, 'right')
        self.line(0, 1273, 900, 1273, INK)
        footer = PREVIEW if self.preview else 'mm  /  Schéma bez měřítka'
        self.text(0, 1299, 702, footer+'   '+self.check_id, 15, AMBER if self.preview else MUTED)
        self.text(715, 1299, 185, f'Strana {self.page}', 16, INK, True, 'right')

    def row(self, y, widths, values, index=0, right=(), h=37):
        self.rect(0, y, sum(widths), h, INK if index == 0 else PALE if index%2 == 0 else WHITE)
        x = 0
        for i, (w, text) in enumerate(zip(widths, values, strict=True)):
            self.text(x+9, y+h/2-1, w-18, text, 16, WHITE if not index else INK,
                      i == 0 or not index, 'right' if i in right else 'left')
            x += w
        return y+h

    def finish(self):
        if not self.page or not self.p.end():
            raise ValueError('Výstup PDF se nepodařilo dokončit.')
        result = bytes(self.buffer.data())
        if not result.startswith(b'%PDF-') or not result.rstrip().endswith(b'%%EOF'):
            raise ValueError('Tisk vytvořil neúplný soubor PDF.')
        return result


def _overview(pdf):
    data = pdf.data
    parts = data['parts']
    cutting = data.get('cutting', {})
    pdf.new('Výrobní přehled', 'Zakázka')
    metrics = [('Dílců', len(parts)), ('Operací', sum(len(p['operations']) for p in parts)),
               ('Desek v nářezu', len(cutting.get('sheets', ()))),
               ('Mimo nářez', len(cutting.get('skipped', ())))]
    for i, (label, value) in enumerate(metrics):
        x = i*228
        pdf.rect(x, 100, 216, 92, PALE)
        pdf.text(x+15, 123, 186, label, 16, MUTED)
        pdf.text(x+15, 161, 186, value, 30, AMBER if i == 3 and value else ACCENT, True)
    profile = data['profile']
    scope = data.get('scope', {})
    select = 'Dílčí zakázka' if scope.get('partial') else 'Rozsah'
    pdf.text(0, 221, 898, f"{select} · {scope.get('label', data['name'])}    /    Profil · {profile.get('name', 'Dílna')}",
             17, INK, True)
    source = BASIS_NAMES.get(profile.get('basis', 'rough'), 'ověřte profil')
    work = BASIS_NAMES.get(profile.get('workBasis', 'finished'), 'ověřte profil')
    pdf.text(0, 248, 898, f'Řezání · {source}   /   Obrábění · {work}   /   Výkresy a STEP · hotový dílec', 16, MUTED)
    pdf.text(0, 276, 898, 'Montáž, první kus a import u příjemce nejsou ověřeny. Před sérií vyzkoušejte první kus.',
             16, AMBER, True)
    y = 297

    def section(title, widths, headings, rows, right=()):
        nonlocal y
        for i, row in enumerate(rows):
            page = y+37 > 1257 or (i == 0 and y+134 > 1257)
            if page:
                pdf.new('Výrobní přehled', 'Zakázka')
                y = 82
            if not i or page:
                pdf.text(0, y+28, 890, title, 21, INK, True)
                y = pdf.row(y+54, widths, headings, right=right)
            y = pdf.row(y, widths, row, i+1, right)
        y += 14

    if data.get('issues'):
        section('Před výrobou dořešte', [150, 750], ['Místo', 'Kontrola'],
                ([r.get('id') or 'Zakázka', r['message']] for r in data['issues']))
    section('Kusovník podle shodných dílců', [145, 236, 145, 174, 145, 55],
            ['Vzor', 'Dílec', 'Kód', 'D × Š × T', 'Hrubá D × Š', 'Ks'],
            ([p['id'], p['name'], p['code'], _size(*dimensions(p)),
              _size(*dimensions(p, basis='rough')[:2]), p['quantity']] for p in data['bom']),
            (3, 4, 5))
    section('Materiál na polotovary', [190, 240, 115, 81, 131, 143],
            ['Kód', 'Materiál', 'Tloušťka', 'Kusů', 'Plocha m²', 'Délka tyčí m'],
            ([m['code'], m['material'], _n(m['thickness']), m['quantity'],
              '' if m.get('rod') else _n(m['area']), _n(m['length']/1000) if m.get('rod') else '']
             for m in data.get('materials', [])), (2, 3, 4, 5))
    section('Spotřeba pásek včetně přídavků', [180, 260, 185, 90, 185],
            ['Kód', 'Materiál', 'Tloušťka × šířka', 'Kusů', 'Délka m'],
            ([b.get('code', ''), b['material'], _size(b['thickness'], b['width']),
              b.get('quantity', b.get('count')), _n(b['length']/1000)] for b in data.get('edges', [])),
            (2, 3, 4))
    section('Kování a spoje', [240, 512, 148], ['Kód', 'Název', 'Množství'],
            ([h.get('code', ''), h['name'], f"{h['count']} {h.get('unit') or 'ks'}"]
             for h in data.get('hardware', [])), (2,))
    if data.get('consumables'):
        section('Orientační spotřeba · dávku lepidla ověřte v technickém listu', [670, 230],
                ['Materiál', 'Odhad'],
                ([r['name'], _n(r['quantity'])+' '+r['unit']] for r in data['consumables']), (1,))
    section('Dílce vynechané v nářezu', [153, 747], ['ID', 'Důvod'],
            ([key, cutting.get('reasons', {}).get(key, '')] for key in cutting.get('skipped', [])))
    section('Externí modely vyžadující samostatný export', [153, 747], ['Výrobek', 'Název'],
            ([p['productId'], p['name']] for p in data.get('external', [])))


def _labels(pdf):
    cutting = pdf.data.get('cutting', {})
    stock = {p['id']: i for i, s in enumerate(cutting.get('sheets', []), 1) for p in s['placements']}
    for i, part in enumerate(pdf.data['parts']):
        pos = i % 12
        if pos == 0:
            pdf.new()
        x, y = 450*(pos%2), 220*(pos//2)
        pdf.rect(x+1, y+1, 448, 218, WHITE, LINE)
        x += 17
        pdf.text(x, y+26, 225, part['id'], 24, INK, True)
        tag = 'Deska '+str(stock[part['id']]) if part['id'] in stock else 'Mimo nářez'
        pdf.text(x+229, y+26, 187, tag, 17, ACCENT, True, 'right')
        pdf.line(x, y+47, x+416, y+47)
        pdf.text(x, y+62, 416, part['name']+'  /  '+part['product'], 16, INK, True)
        pdf.text(x, y+83, 416, part['code']+'  /  '+part['material'], 15, MUTED)
        pdf.text(x, y+105, 416, 'Finál   '+_size(*dimensions(part))+' mm', 17, INK, True)
        pdf.text(x, y+126, 416, 'Hrubé   '+_size(*dimensions(part, basis='rough'))+' mm', 15)
        grain = part.get('grain', '').upper() or 'volně'
        orient = axes(part['thicknessAxis']).upper()
        pdf.text(x, y+147, 416, f"{orient}  /  Vlákna {grain}  /  montáž {pdf.place(part)}  /  čelo Y+", 15)
        sides = '   '.join(b['edge'].upper()+' '+_n(b['thickness']) for b in part['bands'])
        pdf.text(x, y+169, 416, 'Pásky   '+sides if sides else 'Bez pásek', 15, AMBER)
        ticket = hashlib.sha256((pdf.revision+'|'+part['id']).encode()).hexdigest()[:10].upper()
        pdf.text(x, y+196, 124, 'S'+ticket, 14, INK, True)
        pdf.text(x+126, y+196, 290, PREVIEW if pdf.preview else pdf.check_id or 'Dílna 3.2.0',
                 14, AMBER if pdf.preview else MUTED, pdf.preview, 'right')


def _tag_operations(pdf, marks):
    taken = []
    for n, x, y, vertical in marks:
        for radius in (33, 54, 76, 98, 129, 158):
            offsets = [(radius, 0), (-radius, 0), (0, radius), (0, -radius),
                       (radius, radius), (radius, -radius), (-radius, radius), (-radius, -radius)]
            if vertical:
                offsets[:4] = offsets[2:4]+offsets[:2]
            dest = next(((x+a, y+b) for a, b in offsets if 34 < x+a < 798 and 297 < y+b < 625
                         and all(abs(x+a-u)>43 or abs(y+b-v)>22 for u, v in taken)), None)
            if dest:
                break
        if not dest:
            continue
        u, v = dest
        taken.append(dest)
        pdf.line(x, y, u, v, ACCENT)
        pdf.rect(u-20, v-10, 40, 20, WHITE)
        pdf.text(u-20, v-1, 40, n, 14, ACCENT, True, 'center')


def _diagram(pdf, part, face, items):
    points = outline(part, face)
    a, b = zip(*points)
    w, h = max(a)-min(a), max(b)-min(b)
    scale = min(680/w, 325/h)
    left, top = 419-w*scale/2, 460-h*scale/2
    right, bottom = left+w*scale, top+h*scale
    u, v, _ = axes(face[0]).upper()

    def project(x, y):
        return left+(x-min(a))*scale, bottom-(y-min(b))*scale

    def polygon(path):
        return QPolygonF([QPointF(*project(*p)) for p in path])

    p = pdf.p
    p.setBrush(QColor(PALE))
    p.setPen(QPen(QColor(INK), 2))
    box = QRectF(left, top, w*scale, h*scale)
    if part.get('axis') == face[0]:
        p.drawEllipse(box)
    elif part.get('radius'):
        radius = corner_radius(part)
        p.drawRoundedRect(box, radius*scale, radius*scale)
    else:
        p.drawPolygon(polygon(points))
    if part['thicknessAxis'] == face[0]:
        for band in part['bands']:
            start, end = edge_line(part, face, band['edge'])
            pdf.line(*project(*start), *project(*end), AMBER, 5)
    for x in (left, right):
        pdf.line(x, bottom+6, x, bottom+36)
        pdf.line(x-4, bottom+34, x+4, bottom+26, MUTED)
    for y in (top, bottom):
        pdf.line(right+6, y, right+36, y)
        pdf.line(right+26, y+4, right+34, y-4, MUTED)
    pdf.line(left, bottom+30, right, bottom+30, MUTED)
    pdf.line(right+30, top, right+30, bottom, MUTED)
    pdf.text(266, bottom+46, 306, f'{u}   {_n(w)}', 16, MUTED, True, 'center')
    p.save()
    p.translate(right+52, top+h*scale/2)
    p.rotate(-90)
    pdf.text(-110, 0, 220, f'{v}   {_n(h)}', 16, MUTED, True, 'center')
    p.restore()
    # The footprint and dimensions retain their original engineering axes
    # on the reverse side. Use the same physical datum edge after flipping.
    pdf.line(12, 326, 50, 326, ACCENT, 2)
    pdf.line(12, 326, 12, 288, ACCENT, 2)
    pdf.line(50, 326, 43, 320, ACCENT, 2)
    pdf.line(50, 326, 43, 332, ACCENT, 2)
    pdf.line(12, 288, 6, 295, ACCENT, 2)
    pdf.line(12, 288, 18, 295, ACCENT, 2)
    pdf.text(21, 291, 42, v+'+', 14, ACCENT, True)
    pdf.text(42, 346, 35, u+'+', 14, ACCENT, True)
    pdf.text(4, 346, 23, '0', 14, ACCENT, True)
    marks = []
    for i, op in items:
        p.setPen(QPen(QColor(ACCENT), 1.8))
        p.setBrush(QColor(WHITE if op.get('through') else '#ACDCD3'))
        if op['kind'] == 'drill':
            x, y = project(op['u'], op['v'])
            r = op['diameter']*scale/2
            p.drawEllipse(QPointF(x, y), r, r)
        elif op['kind'] in EDGE_OPS:
            start, end = path(part, op)
            x, y = project((start[0]+end[0])/2, (start[1]+end[1])/2)
            pdf.line(*project(*start), *project(*end), ACCENT, 3)
        else:
            shape = path(part, op)
            if op.get('side') == 'outer':
                p.setBrush(Qt.NoBrush)
            p.drawPolygon(polygon(shape))
            x, y = project(*shape[0])
        marks.append((i, x, y, op['kind'] != 'drill'))
    _tag_operations(pdf, marks)


def _op_size(op):
    kind = op['kind']
    if kind == 'drill':
        return 'Ø '+_n(op['diameter'])
    if kind == 'round':
        return op['edge'].upper()+'   R '+_n(op['radius'])
    if kind == 'chamfer':
        return op['edge'].upper()+'   '+_n(op['width'])+'   '+_n(op['angle'])+'°'
    if op.get('points'):
        return f"{len(op['points'])} vrcholů"
    return _size(op['width'], op['height'])


def _part_page(pdf, p, face, items, count):
    pdf.new(p['id']+'   /   '+p['name'], 'Plocha '+face.upper()+' · '+SIDES[face].lower())
    pdf.text(0, 98, 418, p['product'], 19, INK, True)
    pdf.text(430, 98, 470, p['code']+'   /   '+p['material'], 17, MUTED, False, 'right')
    for i, (basis, title) in enumerate([('finished', 'Konečný rozměr'), ('core', 'Jádro'), ('rough', 'Hrubý rozměr')]):
        x = i*304
        pdf.rect(x, 127, 292, 72)
        pdf.text(x+13, 146, 266, title, 15, MUTED)
        pdf.text(x+13, 177, 266, _size(*dimensions(p, basis=basis)), 20, INK, True)
    u, v, t = axes(face[0]).upper()
    grain = p.get('grain', '').upper() or 'volně'
    orientation = axes(p['thicknessAxis']).upper()
    pdf.text(0, 226, 524, f'Osy rozměrů {orientation}    /    Vlákna {grain}    /    Osy nákresu U={u}, V={v}', 16)
    pdf.text(527, 226, 372, f'Směr {direction(face)}    /    Rozměr {t}   {_n(dimensions(p, face[0])[2])}',
             16, ACCENT, True, 'right')
    pdf.line(0, 249, 900, 249)
    face_name = 'líc výkresu' if face[1] == '+' else 'rub · překlopit kolem V, měřit od stejné hrany'
    pdf.text(0, 267, 900, f'Hotový dílec · montáž {pdf.place(p)} · čelo Y+ · {face_name}', 15, MUTED, True)
    rotation = 'otočení dovoleno' if p['rotate'] else 'neotáčet'
    pdf.text(0, 685, 900, f"Nula u hran {u}− a {v}−   /   U {TOWARDS[u.lower()]}   /   V {TOWARDS[v.lower()]}   /   Normála {face.upper()}   /   Nářez · {rotation}",
             15, ACCENT, True)
    _diagram(pdf, p, face, items)
    pdf.line(0, 700, 900, 700)
    title = f'Obrábění plochy {face.upper()}'
    pdf.text(0, 729, 358, title, 20, INK, True)
    pdf.text(357, 729, 542, f'Zobrazeno {len(items)} z {count} operací na této ploše', 16, MUTED, False, 'right')
    widths = [74, 222, 125, 125, 190, 164]
    if items:
        y = pdf.row(755, widths, ['Č.', 'Operace', 'U', 'V', 'Rozměr', 'Hloubka'], right=(2, 3, 4, 5), h=34)
        for i, (n, op) in enumerate(items, 1):
            operation = KINDS[op['kind']]
            if op.get('side'):
                operation += ' vnější' if op['side'] == 'outer' else ' vnitřní'
            depth = _n(op['depth']) + ('   skrz' if op.get('through') else '')
            y = pdf.row(y, widths, [n, operation, _n(op['u']), _n(op['v']), _op_size(op), depth],
                        i, (2, 3, 4, 5), h=34)
        first = next(((n, op) for n, op in items if op['kind'] == 'drill'), None)
        if first:
            n, op = first
            note = f"Střed otvoru {n} · {_n(op['u'])} mm {ORIGIN[u.lower()]} hrany, {_n(op['v'])} mm {ORIGIN[v.lower()]} hrany."
        else:
            note = 'U, V udávají minimum obálky. U hran je uveden začátek úsečky.'
        pdf.text(0, 1055, 895, note, 16, MUTED, True)
    else:
        pdf.text(0, 790, 890, 'Na této ploše nejsou zadané operace.', 18, MUTED)
    if p.get('axis'):
        a, b, length = dimensions(p, p['axis'])
        label = 'Tyč' if is_rod(p) else 'Kruhový profil' if abs(a-b) < 1e-8 else 'Oválný profil'
        pdf.text(0, 841, 890, f"{label} v ose {p['axis'].upper()}    /    Rozměry {_size(a, b, length)}", 18)
    if p.get('radius'):
        pdf.text(0, 841, 890, 'Zaoblené rohy    /    R '+_n(corner_radius(p)), 18)
    pdf.line(0, 1082, 900, 1082)
    pdf.text(0, 1108, 504, 'Olepování hran', 19, AMBER, True)
    pdf.text(557, 1108, 342, 'Tloušťka × šířka   /   Délka s přídavkem', 15, MUTED, False, 'right')
    for i, band in enumerate(p['bands']):
        y = 1143+i*31
        pdf.text(0, y, 65, band['edge'].upper(), 17, AMBER, True)
        pdf.text(66, y, 490, '   '.join(filter(None, (tape_type(band), band.get('code'), band['material']))), 17)
        pdf.text(568, y, 331, _size(band['thickness'], band['width'])+'   /   '+_n(band['length']),
                 17, INK, True, 'right')
    if not p['bands']:
        pdf.text(0, 1150, 890, 'Bez pásek', 17, MUTED)


def _details(pdf, parts):
    for p in parts:
        for face in views(p):
            items = [(i, o) for i, o in enumerate(p['operations'], 1) if o['face'] == face]
            for block in _split(items, 7) if items else [[]]:
                _part_page(pdf, p, face, block, len(items))
        # An atypical outline needs explicit vertex coordinates when the user
        # exports only printable documents, including profiles below local Z=0.
        contours = []
        for field, face in (('profile', 'Y+'), ('plan', 'Z+')):
            if p.get(field):
                contours.append(('Výchozí obrys', face, p[field]))
        for i, op in enumerate(p['operations'], 1):
            if op.get('points'):
                contours.append((f"{i}   {KINDS[op['kind']]}", op['face'].upper(), op['points']))
        rows = [(label, face, j, _n(u), _n(v)) for label, face, points in contours
                for j, (u, v) in enumerate(points, 1)]
        for block in _split(rows, 29):
            pdf.new(p['id']+'   /   '+p['name'], 'Vrcholy obrysů')
            pdf.text(0, 110, 900, 'Body jsou seřazené po obvodu. Poslední vrchol se spojuje s prvním.', 17, MUTED)
            widths = [280, 130, 120, 185, 185]
            y = pdf.row(149, widths, ['Obrys', 'Plocha', 'Vrchol', 'U', 'V'], right=(2, 3, 4))
            for i, row in enumerate(block, 1):
                y = pdf.row(y, widths, row, i, (2, 3, 4))


def _cutting(pdf):
    cutting = pdf.data['cutting']
    for n, s in enumerate(cutting['sheets'], 1):
        placements = list(enumerate(s['placements'], 1))
        for block in _split(placements, 14):
            pdf.new(f"Deska {n}   /   {s['material']}", 'Nářez')
            pdf.text(0, 100, 567, s['code']+'   /   '+_size(s['width'], s['height'], s.get('thickness', 0)),
                     19, INK, True)
            pdf.text(559, 100, 340, f"Využití {s['utilization']:.1f} %".replace('.', ','), 18, ACCENT, True, 'right')
            pdf.text(0, 135, 900, f"Řez {_n(cutting['kerf'])} mm   /   Ořez {_n(s.get('margin', 0))} mm   /   Počátek vlevo nahoře   /   Vlákna po ose X", 16, MUTED)
            scale = min(894/s['width'], 450/s['height'])
            x0, y0 = (900-s['width']*scale)/2, 173
            pdf.rect(x0, y0, s['width']*scale, s['height']*scale, '#F5F5F2', INK)
            for i, m in placements:
                w, h = m['w']*scale, m['h']*scale
                x, y = x0+scale*m['x'], y0+scale*m['y']
                fill = '#C5E4DE' if m['rotated'] else '#D8E6EF'
                pdf.rect(x, y, w, h, fill if block[0][0] <= i <= block[-1][0] else PALE, MUTED)
                if w > 13+8*len(str(i)) and h > 22:
                    label = f"{i}   {m['id']}" if w > 145 else str(i)
                    pdf.text(x+3, y+h/2-1, w-6, label, 15, INK, True, 'center')
            widths = [60, 211, 121, 121, 212, 175]
            y = pdf.row(662, widths, ['Č.', 'Dílec', 'X', 'Y', 'Rozměr X × Y', 'Otočení'], right=(2, 3, 4, 5))
            for j, (i, m) in enumerate(block, 1):
                row = [i, m['id'], _n(m['x']), _n(m['y']), _size(m['w'], m['h']), '90°' if m['rotated'] else '0°']
                y = pdf.row(y, widths, row, j, (2, 3, 4, 5))


def _shopping(pdf):
    rows = sorted(pdf.data['purchases'], key=lambda r: (list(LABELS).index(r['kind']),
                                                       r.get('manufacturer', ''), r.get('code', ''), r['name']))
    for block in _split(rows, 16):
        pdf.new('Nákup materiálu a příslušenství', 'Nákup')
        pdf.text(0, 100, 900, 'Desky podle nářezu   /   Pásky včetně přídavků   /   Ověřte prodejní balení a délky.', 16, MUTED)
        y = pdf.row(130, [200, 190, 370, 140], ['Kategorie', 'Kód', 'Položka', 'Množství'], right=(3,))
        for i, row in enumerate(block):
            kind = row['kind']
            dims = _size(*(row[k] for k in ('width', 'height', 'thickness') if k in row))
            detail = '   /   '.join(str(x) for x in (row.get('manufacturer'), row.get('decor'), dims,
                                                      row.get('reason')) if x and x != row['name'])
            color = AMBER if kind == 'unplaced' else ACCENT
            if i % 2:
                pdf.rect(0, y, 900, 67, PALE)
            pdf.rect(9, y+15, 15, 15, WHITE, MUTED)
            pdf.text(33, y+22, 160, LABELS[kind], 16, color, True)
            pdf.text(209, y+22, 170, row.get('code') or '–', 17, INK, True)
            pdf.text(399, y+22, 350, row['name'], 17)
            pdf.text(769, y+22, 122, f"{_n(row['quantity'])} {row['unit']}", 18, color, True, 'right')
            pdf.text(209, y+47, 680, detail, 15, MUTED)
            y += 67


def write_pdfs(data, put):
    """Keep painter, buffers and fonts confined to the calling thread."""
    app = QGuiApplication.instance()
    if app is None:
        if current_thread() is not main_thread():
            raise RuntimeError('Pro tisk na pozadí musí být spuštěna aplikace Dílna.')
        app = QGuiApplication(['Dilna', '-platform', 'offscreen'])
    if not isinstance(app, QGuiApplication):
        raise RuntimeError('Tisk vyžaduje grafické prostředí Qt.')
    # The Windows "offscreen" platform used in CLI tests can expose no system
    # fonts at all. Never produce a seemingly valid PDF made of missing glyphs.
    if not QFontDatabase.families():
        fonts = Path(os.environ.get('WINDIR', 'C:/Windows'))/'Fonts'
        for name in ('segoeui.ttf', 'segoeuib.ttf'):
            QFontDatabase.addApplicationFont(str(fonts/name))
        if not QFontDatabase.families():
            raise RuntimeError('V prostředí Qt chybí písmo pro tisk. Ověřte instalaci Segoe UI.')

    def render(key, title, draw, *args):
        pdf = Paper(data, title)
        try:
            draw(pdf, *args)
            put('PDF/'+key+'.pdf', pdf.finish())
        finally:
            if pdf.p.isActive():
                pdf.p.end()
            pdf.buffer.close()

    render('prehled', 'Výrobní přehled', _overview)
    render('stitky', 'Štítky', _labels)
    if data.get('purchases'):
        render('nakup', 'Nákup materiálu a příslušenství', _shopping)
    if data.get('cutting', {}).get('sheets'):
        render('narez', 'Nářez', _cutting)
    parts = data['parts']
    for i, batch in enumerate(_split(parts, 150), 1):
        key = 'dilce' if len(parts) <= 150 else f'dilce-{i:03d}'
        render(key, 'Dílenské listy', _details, batch)
