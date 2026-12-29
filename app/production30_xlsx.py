"""Small streaming OOXML writer for the fixed, read-only manufacturing tables.

The portable Windows build needs only the Python standard library. No COM,
office installation, external relationships, formulas or macros are involved.
"""
import io
import math
import re
import zipfile
from xml.sax.saxutils import escape, quoteattr


_MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
_PACKAGE = 'http://schemas.openxmlformats.org/package/2006'
_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml'
_INVALID = re.compile(r'[\x00-\x08\x0b\x0c\x0e-\x1f\ud800-\udfff\ufffe\uffff]')


def _column(n):
    letters = ''
    while n:
        n, remainder = divmod(n-1, 26)
        letters = chr(65 + remainder) + letters
    return letters


def _styles():
    styles = [
        '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>',
        '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" '
        'applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">'
        '<alignment vertical="center" horizontal="center"/></xf>'
    ]
    for band in (0, 3):
        for fmt, alignment in ((0, 'left'), (1, 'right'), (164, 'right')):
            styles.append(f'<xf numFmtId="{fmt}" fontId="0" fillId="{band}" borderId="0" xfId="0" '
                          'applyNumberFormat="1" applyFill="1" applyAlignment="1">'
                          f'<alignment vertical="center" horizontal="{alignment}" indent="1" wrapText="1"/></xf>')
    return f"""<styleSheet xmlns="{_MAIN}">
      <numFmts count="1"><numFmt numFmtId="164" formatCode="0.000###"/></numFmts>
      <fonts count="2">
        <font><name val="Arial"/><sz val="10"/><color rgb="FF1D3140"/></font>
        <font><name val="Arial"/><b/><sz val="10"/><color rgb="FFFFFFFF"/></font>
      </fonts>
      <fills count="4">
        <fill><patternFill patternType="none"/></fill>
        <fill><patternFill patternType="gray125"/></fill>
        <fill><patternFill patternType="solid"><fgColor rgb="FF203D50"/><bgColor indexed="64"/></patternFill></fill>
        <fill><patternFill patternType="solid"><fgColor rgb="FFF0F5F7"/><bgColor indexed="64"/></patternFill></fill>
      </fills>
      <borders count="2">
        <border><left/><right/><top/><bottom/><diagonal/></border>
        <border><left/><right style="thin"><color rgb="FFFFFFFF"/></right><top/><bottom/><diagonal/></border>
      </borders>
      <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
      <cellXfs count="{len(styles)}">{''.join(styles)}</cellXfs>
      <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
    </styleSheet>"""


def _text(value):
    value = str(value)
    if len(value.encode('utf-16-le')) > 65534:
        raise ValueError('Text výrobní tabulky přesahuje 32 767 znaků v buňce XLSX.')
    # Literal Excel escape sequences in part codes must round-trip unchanged.
    value = re.sub(r'_(?=[xX][0-9A-Fa-f]{4}_)', '_x005F_', value)
    return escape(_INVALID.sub(' ', value))


def _cell(ref, value, style):
    if value is None:
        return f'<c r="{ref}" s="{style}"/>'
    if type(value) in (float, int):
        integer = int(value) == value
        s = style + (1 if integer else 2)
        return f'<c r="{ref}" s="{s}"><v>{value}</v></c>'
    return (f'<c r="{ref}" s="{style}" t="inlineStr"><is>'
            f'<t xml:space="preserve">{_text(value)}</t></is></c>')


def _sheet(out, table):
    if len(table.rows) > 1048575:
        raise ValueError(f'List {table.title} přesahuje počet řádků XLSX. Zvolte CSV nebo JSON.')
    cols = [_column(i+1) for i in range(len(table.headings))]
    widths = [max(13, len(h)*1.25+6) for h in table.headings]
    for row in table.rows:
        for i, value in enumerate(row):
            if isinstance(value, str):
                widths[i] = max(widths[i], min(56, len(value)*1.22+6))
            elif type(value) is float:
                widths[i] = max(widths[i], len(f'{value:.6f}')+4)

    def write(xml):
        out.write(xml.encode('utf-8'))

    region = f'A1:{cols[-1]}{1+len(table.rows)}'
    write(f'<worksheet xmlns="{_MAIN}"><dimension ref="{region}"/>'
          '<sheetViews><sheetView workbookViewId="0" showGridLines="0">'
          '<pane xSplit="1" ySplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"/>'
          '</sheetView></sheetViews><sheetFormatPr defaultRowHeight="19"/><cols>')
    for i, width in enumerate(widths, 1):
        write(f'<col min="{i}" max="{i}" width="{math.ceil(width)}" customWidth="1"/>')
    write('</cols><sheetData><row r="1" ht="26" customHeight="1">')
    write(''.join(_cell(c+'1', h, 1) for c, h in zip(cols, table.headings)))
    write('</row>')
    for i, row in enumerate(table.rows, 2):
        cells = []
        height = 20
        for col, value, width in zip(cols, row, widths, strict=True):
            if isinstance(value, str) and (len(value) > 40 or '\n' in value):
                lines = sum(max(1, math.ceil(len(v)*1.22/(width-2))) for v in value.split('\n'))
                height = max(height, min(408, 5+lines*15))
            cells.append(_cell(col+str(i), value, 2 if i%2 == 0 else 5))
        write(f'<row r="{i}" ht="{height}" customHeight="1">{"".join(cells)}</row>')
    write('</sheetData>')
    if table.rows:
        write(f'<autoFilter ref="{region}"/>')
    write('<pageMargins left="0.35" right="0.35" top="0.5" bottom="0.5" header="0.2" footer="0.2"/>'
          '<pageSetup paperSize="9" orientation="landscape"/></worksheet>')


def workbook(tables):
    stream = io.BytesIO()
    with zipfile.ZipFile(stream, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=3) as book:
        book.writestr('_rels/.rels', f'<Relationships xmlns="{_PACKAGE}/relationships">'
                      f'<Relationship Id="rId1" Type="{_REL}/officeDocument" Target="xl/workbook.xml"/>'
                      '</Relationships>')
        content = [f'<Types xmlns="{_PACKAGE}/content-types">',
                   '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
                   '<Default Extension="xml" ContentType="application/xml"/>',
                   f'<Override PartName="/xl/workbook.xml" ContentType="{_MIME}.sheet.main+xml"/>',
                   f'<Override PartName="/xl/styles.xml" ContentType="{_MIME}.styles+xml"/>']
        sheets = [f'<workbook xmlns="{_MAIN}" xmlns:r="{_REL}"><bookViews><workbookView/></bookViews><sheets>']
        rels = [f'<Relationships xmlns="{_PACKAGE}/relationships">',
                f'<Relationship Id="style" Type="{_REL}/styles" Target="styles.xml"/>']
        for i, table in enumerate(tables, 1):
            target = f'worksheets/sheet{i}.xml'
            content.append(f'<Override PartName="/xl/{target}" ContentType="{_MIME}.worksheet+xml"/>')
            sheets.append(f'<sheet name={quoteattr(table.title)} sheetId="{i}" r:id="rId{i}"/>')
            rels.append(f'<Relationship Id="rId{i}" Type="{_REL}/worksheet" Target="{target}"/>')
            with book.open('xl/'+target, 'w') as out:
                _sheet(out, table)
        book.writestr('[Content_Types].xml', ''.join(content)+'</Types>')
        book.writestr('xl/workbook.xml', ''.join(sheets)+'</sheets></workbook>')
        book.writestr('xl/_rels/workbook.xml.rels', ''.join(rels)+'</Relationships>')
        book.writestr('xl/styles.xml', _styles())
    return stream.getvalue()
