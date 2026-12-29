"""Dílna for Windows. The embedded editor uses local files only."""
import base64
import json
import mimetypes
import os
import re
import sys
import tempfile
from pathlib import Path
from urllib.parse import unquote

VERSION='3.2.0'
# Patch releases keep libraries, recovery files and preferences in the same profile.
PROFILE_VERSION=''.join(VERSION.split('.')[:2])
PROFILE='DilnaStudio'+PROFILE_VERSION
FROZEN=getattr(sys,'frozen',False)
ROOT=Path(sys.executable).parent if FROZEN else Path(__file__).resolve().parents[1]
WEB=ROOT/'app'
CYCLES_SCRIPT=ROOT/'integrations'/'blender'/'cycles.py'
sys.path.insert(0,str(ROOT/'vendor'))
CHECK='--check' in sys.argv
TEST=ROOT/'checks'
if CHECK and sys.argv[-1] in ('endurance32','catalogue32','order32','flow32','references32'):
    TEST=TEST/sys.argv[-1]
LOCAL=Path(os.environ.get('LOCALAPPDATA',Path.home()))
PORTABLE=FROZEN and (ROOT/'portable.txt').is_file()
DATA=TEST/'profile' if CHECK else ROOT/'Profil' if PORTABLE else LOCAL/PROFILE
DATA.mkdir(parents=True,exist_ok=True)
flags='--disable-background-networking --disable-component-update --no-first-run'
if sys.platform=='win32':
    # Keep Chromium's accelerated ANGLE/WebGL path. Present its completed
    # texture through Qt's OpenGL backend to avoid torn UI tiles on D3D11.
    # Only affect this process. Allow the previous path on older adapters.
    if '--d3d11' in sys.argv or '--safe-ui' in sys.argv:
        os.environ['QSG_RHI_BACKEND']='d3d11'
    if os.environ.setdefault('QSG_RHI_BACKEND','opengl')=='d3d11':
        os.environ.setdefault('QT_D3D_NO_FLIP','1')
    if '--safe-ui' in sys.argv:
        # Manual fallback for incompatible drivers. WebGL remains enabled.
        flags+=' --disable-gpu-compositing'
    else:
        flags+=' --ui-disable-partial-swap --disable-partial-raster'
        if os.environ['QSG_RHI_BACKEND']=='opengl':
            flags+=' --enable-gpu-memory-buffer-compositor-resources --enable-native-gpu-memory-buffers'
os.environ['QTWEBENGINE_CHROMIUM_FLAGS']=flags
from PySide6.QtCore import (QObject,QTimer,QUrl,Slot,Signal,QProcess,QThreadPool,QRunnable,
                            Qt,QSizeF,QMarginsF,QRectF,QStandardPaths)
from PySide6.QtGui import QColor,QIcon,QPainter,QPageSize,QPageLayout,QPdfWriter
from PySide6.QtSvg import QSvgRenderer
from PySide6.QtWidgets import QApplication,QFileDialog,QMainWindow,QMessageBox
from PySide6.QtWebChannel import QWebChannel
from PySide6.QtWebEngineWidgets import QWebEngineView
from PySide6.QtWebEngineCore import (QWebEnginePage,QWebEngineSettings,QWebEngineProfile,
                                      QWebEngineUrlRequestInterceptor)
import storage
import drafts
from timing import ForegroundClock

AUTO=DATA/'obnova.dilna'
CAT=json.loads((WEB/'catalog.json').read_text('utf8'))
SAMPLES=['Kuchyně L','Skříň pod šikminou','Deska s otvorem']
EXAMPLES={
    'dvojice':'3.2.0/Zkušební dvojice',
    'seststran':'3.2.0/Šest stran',
    'koliky':'3.1/Korpus na kolíky',
    'konfirmaty':'3.1/Skříňka na konfirmáty',
    'minifix':'3.1/Rozebíratelná skříň',
    'panty':'3.1/Skříň s panty Blum',
    'komoda':'3.1/Komoda MOVENTO',
    'podperky':'3.1/Knihovna s podpěrkami',
    'linka':'3.1/Kuchyňská linka',

    'studio':'Vlastní sestava','pro':'Komoda a knihovna','panel':'Obrábění ze šesti stran',
    'kitchen':'Kuchyně L – kamera', 'workshop':'Pokoje/Truhlářská dílna',
    'bedroom':'Pokoje/Ložnice s knihovnou','hall':'Pokoje/Předsíň s botníkem',
    'u':'Kuchyň do U','study':'Pracovna pro dva','attic':'Šatna pod lomenou střechou',
    'step':'Úprava STEP','slant':'Skříň pod šikminou','plate':'Deska s otvorem',
}
PROJECT_FILTER='Projekt Dílna (*.dilna *.dilna.bak)'
EXTENSIONS={'glb':'glTF (*.glb)','obj':'Wavefront (*.obj)','stl':'STL (*.stl)',
    'pdf':'Výkres (*.pdf)','png':'Obrázek (*.png)','jpg':'Fotografie (*.jpg)',
    'step':'STEP (*.step)','json':'Knihovna (*.json)','csv':'Tabulka dílců (*.csv)'}


def encode(b):
    return base64.b64encode(b).decode('ascii')


def file_data(path):
    if path.stat().st_size>100*1024**2:raise ValueError('Soubor přesahuje 100 MB.')
    return 'data:'+(mimetypes.guess_type(str(path))[0] or 'application/octet-stream')+';base64,'+encode(path.read_bytes())


def obj_materials(path):
    # Only pack explicit siblings of the imported model. Leave unsupported
    # channels to the neutral fallback in the viewer.
    def sibling(ref,extensions):
        candidate=(path.parent/str(ref).strip('"')).resolve()
        if not candidate.is_relative_to(path.parent.resolve()) or candidate.suffix.lower() not in extensions:
            raise ValueError('Materiály OBJ musí být v adresáři modelu.')
        return candidate
    materials={}
    for line in path.read_text('utf8',errors='replace').splitlines():
        decl=line.strip().split(None,1)
        if len(decl)!=2 or decl[0]!='mtllib':continue
        lib=sibling(decl[1],{'.mtl'})
        if not lib.exists():continue
        current=None
        for line in lib.read_text('utf8',errors='replace').splitlines():
            args=line.partition('#')[0].strip().split(None,1)
            if len(args)!=2:continue
            key,raw=args
            if key=='newmtl':
                current=materials.setdefault(raw,{})
            elif current is not None:
                if key=='Kd':
                    colors=list(map(float,raw.split()[:3]))
                    if len(colors)==3:current['color']=colors
                if key in ('d','Tr'):current['opacity']=float(raw) if key=='d' else 1-float(raw)
                if key=='map_Kd' and not raw.startswith('-'):
                    child=sibling(lib.parent/raw.strip('"'),{'.png','.jpg','.jpeg','.webp'})
                    if child.is_file():current['map']=file_data(child)
    return materials


def asset(path):
    ext=path.suffix.lower()[1:]
    result=dict(name=path.stem,ext=ext)
    if ext in ('stp','step','dxf'):
        import cad
        if ext=='dxf': result['profiles']=cad.dxf_profiles(path)
        else: result.update(mesh=cad.load_step(path),data=file_data(path))
    elif ext=='gltf':
        gltf=json.loads(path.read_text('utf-8-sig'))
        for obj in gltf.get('buffers',[])+gltf.get('images',[]):
            uri=obj.get('uri','')
            if uri and not uri.startswith('data:'):
                child=(path.parent/unquote(uri)).resolve()
                if not child.is_relative_to(path.parent.resolve()) or child.suffix.lower() not in ('.bin','.png','.jpg','.webp','.jpeg'):
                    raise ValueError('Externí data glTF musí být ve složce modelu.')
                obj['uri']=file_data(child)
        result['data']='data:model/gltf+json;base64,'+encode(json.dumps(gltf).encode())
    elif ext in ('png','jpg','jpeg','glb','obj','stl'):
        result['data']=file_data(path)
        if ext=='obj':result['materials']=obj_materials(path)
    else: raise ValueError('Nepodporovaný formát.')
    return result


def pdf(path,drawings):
    writer=QPdfWriter(str(path))
    writer.setPageLayout(QPageLayout(QPageSize(QPageSize.A4),QPageLayout.Landscape,QMarginsF(10,10,10,10)))
    writer.setResolution(300)
    painter=QPainter(writer)
    if not painter.isActive():raise ValueError('Výkres nelze zapsat. Zavřete dokument v prohlížeči a zkuste znovu.')
    try:
        for i,svg in enumerate(drawings):
            if i:writer.newPage()
            renderer=QSvgRenderer(svg.encode('utf8'))
            if not renderer.isValid(): raise ValueError('Neplatný výkres.')
            renderer.setAspectRatioMode(Qt.KeepAspectRatio)
            renderer.render(painter,QRectF(0,0,writer.width(),writer.height()))
    finally:painter.end()


def read_json(path,default):
    for candidate in (path,Path(str(path)+'.bak')):
        try:
            value=json.loads(candidate.read_text('utf-8-sig'),parse_constant=storage.invalid_number)
            if default is None or isinstance(value,type(default)):return value
        except (OSError,ValueError,RecursionError):pass
    return default


def write_json(path,d):
    storage.atomic(path,lambda f:f.write(json.dumps(d,ensure_ascii=False,allow_nan=False).encode()),backup=True)


class Offline(QWebEngineUrlRequestInterceptor):
    count=0
    def interceptRequest(self,info):
        u=info.requestUrl()
        if u.scheme() in ('qrc','data','blob','about'):return
        if u.isLocalFile() and not u.host():
            path=Path(u.toLocalFile())
            if path.is_absolute() and path.drive.casefold()==WEB.drive.casefold():
                try:
                    if path.resolve().is_relative_to(WEB.resolve()):return
                except (OSError,ValueError,RuntimeError):
                    pass
        self.count+=1
        info.block(True)


class Page(QWebEnginePage):
    def acceptNavigationRequest(self,url,kind,main):
        return main and url.toLocalFile()==str(WEB/'index.html').replace('\\','/')

    def javaScriptConsoleMessage(self,level,msg,line,src):
        if CHECK:
            print(f'{src.split("/")[-1]}:{line} {msg[:450]}',flush=True)
            with (TEST/'console.log').open('a',encoding='utf8') as f:f.write(f'{src.split("/")[-1]}:{line} {msg[:450]}\n')


class Work(QRunnable):
    def __init__(self,task,reply):
        super().__init__()
        self.task,self.reply=task,reply
    def run(self):
        try:self.reply(self.task(),None)
        except Exception as e:self.reply(None,str(e) or 'Výpočet selhal.')


def import_profile(local,library,preferences):
    """Import per-user settings once. Leave the old profile and backup files alone."""
    for dest in (library,preferences):
        if dest.exists():continue
        for folder in ([f'DilnaStudio{i}' for i in range(int(PROFILE_VERSION)-1,14,-1)]+['DilnaStudio']):
            previous=read_json(local/folder/dest.name,None)
            if not isinstance(previous,dict):continue
            try:write_json(dest,previous)
            except OSError:pass
            break


def project_path(link,command,arg):
    if command=='example':
        if not isinstance(arg,str) or arg not in EXAMPLES:raise ValueError('Neznámý ukázkový projekt.')
        return ROOT/'samples'/(EXAMPLES[arg]+'.dilna')
    if arg=='startup':return Path(sys.argv[1])
    if type(arg) is int:return Path(link.recent[arg])
    file=QFileDialog.getOpenFileName(link.window,'Otevřít projekt','',PROJECT_FILTER)[0]
    return Path(file) if file else None


def editable_path(path):
    if path.name.lower().endswith('.dilna.bak'):return None
    return None if path.resolve().is_relative_to((ROOT/'samples').resolve()) else path


class Bridge(QObject):
    done=Signal(str,str)
    event=Signal(str,str)
    completed=Signal(object,object,object)

    def __init__(self,window):
        super().__init__(window)
        self.window=window
        self.completed.connect(self.file_ready,Qt.ConnectionType.QueuedConnection)
        self.file_pool=QThreadPool(self)
        self.file_pool.setMaxThreadCount(1)
        self.reading=False
        self.edits=0
        self.current=None
        self.pending=None
        self.recent=read_json(DATA/'posledni.json',[])
        self.render=None
        self.pool=QThreadPool(self)
        self.pool.setMaxThreadCount(1)
        # Recovery jobs must finish in order, even while the CAD worker is busy.
        self.recovery_pool=QThreadPool(self)
        self.recovery_pool.setMaxThreadCount(1)
        self.preferences=DATA/'prostredi.json'
        self.out_path=None
        self.draft,self.draft_lock=drafts.reserve(AUTO)
        self.restore=storage.recover(self.draft)
        self.library=DATA/'knihovna.json'
        if not CHECK and not PORTABLE and DATA==LOCAL/PROFILE:
            import_profile(LOCAL, self.library, self.preferences)

    def remember(self,path):
        self.current=path
        self.recent=([str(path)]+[p for p in self.recent if p!=str(path)])[:10]
        write_json(DATA/'posledni.json',self.recent)

    def destination(self,name,ext,kind=None):
        safe=re.sub(r'[\\/:*?"<>|]','_',name)[:90] or 'Návrh'
        if CHECK:return TEST/(safe+'.'+ext)
        start=Path(QStandardPaths.writableLocation(QStandardPaths.DocumentsLocation))/(safe+'.'+ext)
        path=QFileDialog.getSaveFileName(self.window,'Uložit jako',str(start),kind or EXTENSIONS[ext])[0]
        if path:return Path(path if path.lower().endswith('.'+ext) else path+'.'+ext)

    @Slot(object,object,object)
    def file_ready(self,callback,data,error):
        self.reading=False
        callback(data,error)

    def transfer(self,command,a,reply):
        # Only the main thread may open a dialog or mutate document identity.
        # ZIP, UTF-8 conversion, JSON validation and atomic writes run off it.
        if self.reading:raise ValueError('Počkejte na dokončení práce se souborem.')
        save=command=='save'
        if save:
            path=self.current if self.current and not a['as'] else self.destination(a['project']['title'],'dilna',PROJECT_FILTER)
        else:
            self.pending=None
            path=project_path(self,command,a)
        if not path:return reply(None)
        turn=self.edits
        def perform():
            if save:
                storage.save(path,a['project'])
                return None
            return storage.read(path)
        def apply(data,error):
            if error:return reply(None,error)
            try:
                if save:
                    self.remember(path)
                    if self.edits==turn:self.clear_recovery()
                    reply(self.recent)
                else:
                    self.pending=editable_path(path)
                    reply(data)
            except Exception as exc:reply(None,str(exc))
        self.reading=True
        self.file_pool.start(Work(perform,lambda value,error:self.completed.emit(apply,value,error)))

    @Slot(str,str,str)
    def request(self,ticket,command,payload):
        def reply(data=None,error=None):
            try:result=json.dumps({'data':data,'error':error},ensure_ascii=False,allow_nan=False)
            except (TypeError,ValueError,RecursionError):
                result=json.dumps({'error':'Výsledek obsahuje neplatná čísla nebo neúplná data.'})
            self.done.emit(ticket,result)
        try:
            if command=='inspect' and CHECK and hasattr(self.window.view,'capture'):
                name=re.sub('[^0-9a-z_-]','',json.loads(payload))
                self.window.view.capture(TEST/(name+'.png'),reply)
                return
            if command=='autosave':
                def checkpoint():
                    storage.save(self.draft,json.loads(payload))
                    return True
                self.recovery_pool.start(Work(checkpoint,reply))
                return
            if command.startswith('production:'):
                # Only ask for a destination on the GUI thread. The payload
                # can contain tens of thousands of setup and placement rows.
                title=command.partition(':')[2]
                path=self.destination(title+' – výroba','zip','Výrobní balíček (*.zip)')
                if not path:return reply(None)
                def package():
                    from production30 import write_package
                    order=json.loads(payload)
                    if not order.get('revision') or not order.get('snapshot'):
                        raise ValueError('Chybí revize výroby. Znovu otevřete přehled zakázky.')
                    return write_package(path,order)
                self.pool.start(Work(package,reply))
                return
            a=json.loads(payload)
            if command in ('read','example','save') and a!='restore':
                return self.transfer(command,a,reply)
            if command=='productionSettings':
                path=DATA/'vyroba.json'
                if a is None:return reply(read_json(path,{}))
                if not isinstance(a,dict) or len(payload)>65536:raise ValueError('Neplatné nastavení výroby.')
                write_json(path,a)
                return reply(True)
            if command in ('cad','preview'):
                def evaluate():
                    import cad
                    return cad.preview(a) if command=='preview' else cad.evaluate(a)
                self.pool.start(Work(evaluate,reply))
                return
            reply(self.execute(command,a))
        except Exception as e:
            reply(None,str(e) or 'Operaci se nepodařilo dokončit.')

    def execute(self,cmd,a):
        if cmd=='checkStep' and CHECK:
            import cad
            f=TEST/'base.step'
            cad.write_step(f,dict(shape='rect',w=600,d=400,h=25,ops=[]))
            return asset(f)
        if cmd=='checkDXF' and CHECK:
            import ezdxf,cad
            f=TEST/'profile.dxf'
            doc=ezdxf.new(units=ezdxf.units.MM)
            doc.modelspace().add_lwpolyline([(0,0),(600,0),(500,350),(40,300)],close=True)
            doc.saveas(f)
            return cad.load_dxf(f)
        if cmd=='init':
            return dict(catalog=CAT,library=read_json(self.library,{}),recent=self.recent,
                        preferences=read_json(self.preferences,{}),
                        recovery=bool(self.restore),test=CHECK,render=self.blender() is not None,
                        startup=bool(len(sys.argv)>1 and sys.argv[1].lower().endswith('.dilna')))
        if cmd=='dirty':
            self.edits+=1
            self.window.dirty=bool(a)
        elif cmd=='presets':
            if a=='shop31':
                return json.loads((ROOT/'samples/3.1/Výrobní šablony.json').read_text('utf-8-sig'))
            return json.loads((ROOT/'samples/Pokoje/Nábytek a dekory.json').read_text('utf-8-sig'))
        elif cmd in ('read','example'):
            self.pending=None
            if a=='restore':return self.restore
            path=project_path(self,cmd,a)
            if not path:return
            data=storage.read(path)
            self.pending=editable_path(path)
            return data
        elif cmd=='accept':
            if a and self.pending:self.remember(self.pending)
            else:self.current=None
            self.pending=None
            if a!='restore':self.clear_recovery()
            return self.recent
        elif cmd=='preferences':
            if not isinstance(a,dict):raise ValueError('Neplatné předvolby.')
            write_json(self.preferences,a)
        elif cmd=='save':
            file=self.current if self.current and not a['as'] else self.destination(a['project']['title'],'dilna',PROJECT_FILTER)
            if not file:return
            storage.save(file,a['project'])
            self.remember(file)
            self.clear_recovery()
            return self.recent
        elif cmd=='library':write_json(self.library,a)
        elif cmd=='import':
            types={'json':'Knihovna (*.json)','texture':'Textura (*.png *.jpg *.jpeg)',
                   'model':'Modely a profily (*.glb *.gltf *.obj *.stl *.step *.stp *.dxf)'}
            file=QFileDialog.getOpenFileName(self.window,'Importovat','',types[a])[0]
            if file:
                if a=='json':return json.loads(Path(file).read_text('utf-8-sig'))
                return asset(Path(file))
        elif cmd=='export':
            ext=a['ext']
            if ext=='pdf' and not 1<=len(a.get('data',[]))<=64:raise ValueError('Zadejte 1 až 64 pohledů.')
            if ext not in EXTENSIONS:raise ValueError('Nepovolený výstup.')
            path=self.destination(a['title'],ext)
            if not path:return
            if ext=='pdf':pdf(path,a['data'])
            elif ext=='step':
                import cad
                cad.write_step(path,a['data'])
            elif ext=='json':write_json(path,a['data'])
            elif ext=='csv':storage.atomic(path,lambda f:f.write(a['data'].encode('utf-8-sig')))
            else:storage.atomic(path,lambda f:f.write(base64.b64decode(a['data'])))
            return str(path)
        elif cmd=='render':return self.start_render(a)
        elif cmd=='cancel' and self.render:
            self.render.kill()
        elif cmd=='close':
            self.window.approved=True
            self.clear_recovery()
            QTimer.singleShot(1,self.window.close)
        elif cmd=='checkMode' and CHECK:return sys.argv[-1]
        elif cmd=='thumb' and CHECK:
            if a['id'] not in {i['id'] for i in CAT if i['kind']=='models'} and not re.fullmatch('kit-[a-zA-Z0-9_-]{1,48}',a['id']): raise ValueError()
            storage.atomic(WEB/'thumbs'/(a['id']+'.png'),lambda f:f.write(base64.b64decode(a['image'])))
        elif cmd=='inspect' and CHECK:
            name=re.sub('[^0-9a-z_-]','',a)
            return self.window.view.grab().save(str(TEST/(name+'.png')))
        elif cmd=='resize' and CHECK:self.window.resize(*a)
        elif cmd=='sampleExtra' and CHECK:
            name={'kitchen':'Kuchyň do U','roof':'Šatna pod lomenou střechou','study':'Pracovna pro dva'}[a['file']]
            storage.save(TEST/(name+'.dilna'),a['project'])
        elif cmd=='sample' and CHECK:
            storage.save(TEST/(SAMPLES[a['i']]+'.dilna'),a['project'])
        elif cmd=='reference32' and CHECK:
            if not re.fullmatch(r'[a-z0-9-]{1,60}',a['id']):raise ValueError('Název vzorku')
            path=TEST/(a['id']+'.dilna')
            storage.save(path,a['project'])
            return storage.read(path)
        elif cmd=='progress32' and CHECK:
            with (TEST/'cycles.jsonl').open('a',encoding='utf8') as f:
                print(json.dumps(a),file=f)
        elif cmd=='finish' and CHECK:
            write_json(TEST/'result.json',dict(result=a,blocked=offline.count,host=getattr(offline,'version','Qt')))
            QTimer.singleShot(150,lambda:app.exit(0 if a.get('ok') else 1))
        return True

    def clear_recovery(self):
        self.recovery_pool.waitForDone()
        self.draft.unlink(missing_ok=True)
        Path(str(self.draft)+'.bak').unlink(missing_ok=True)
        self.restore=None

    def blender(self):
        if not CYCLES_SCRIPT.is_file():return None
        configured=os.environ.get('DILNA_BLENDER')
        if configured:
            path=Path(configured)
            return path if path.is_absolute() and path.is_file() else None
        for path in [ROOT/'Blender'/'blender.exe',ROOT/'deps'/'blender-4.5.18-windows-x64'/'blender.exe']:
            if path.is_file():return path

    def start_render(self,a):
        if a['ext'] not in ('png','jpg'):raise ValueError('Použijte formát PNG nebo JPEG.')
        if self.render:raise ValueError('Probíhá výpočet obrazu.')
        blender=self.blender()
        if not blender:raise ValueError('Zkontrolujte cestu DILNA_BLENDER a skript integrations/blender/cycles.py.')
        path=self.destination(a['title'],a['ext'])
        if not path:return
        self.job=tempfile.TemporaryDirectory(dir=DATA)
        job=Path(self.job.name)
        (job/'scene.glb').write_bytes(base64.b64decode(a.pop('binary')))
        hdri=next(i for i in CAT if i['kind']=='hdri' and i['id']==a['settings']['env'])
        a['env']=str(WEB/'assets'/hdri['entry'])
        a['output']=str(job/('frame.'+a['ext']))
        write_json(job/'job.json',a)
        self.out_path=path
        proc=QProcess(self)
        self.render=proc
        proc.setProcessChannelMode(QProcess.MergedChannels)
        def output():
            msg=bytes(proc.readAllStandardOutput()).decode('utf8','replace')
            with (DATA/'render.log').open('a',encoding='utf8') as f:f.write(msg)
            hits=re.findall(r'Sample (\d+)/(\d+)',msg)
            if hits:self.event.emit('progress',' / '.join(hits[-1]))
        def finished(code,*_):
            try:
                if code==0 and Path(a['output']).is_file():
                    storage.atomic(path,lambda f:f.write(Path(a['output']).read_bytes()))
                    self.event.emit('rendered',str(path))
                else:self.event.emit('failed','Výpočet byl zastaven nebo selhal. Podrobnosti najdete v '+str(DATA/'render.log'))
            except OSError as e:self.event.emit('failed',str(e))
            finally:
                self.render=None
                self.job.cleanup()
                proc.deleteLater()
        proc.readyReadStandardOutput.connect(output)
        proc.finished.connect(finished)
        (DATA/'render.log').write_text('','utf8')
        proc.start(str(blender),['-b','--factory-startup','--offline-mode','--disable-autoexec',
                 '--python-exit-code','1','--python',str(CYCLES_SCRIPT),'--',str(job)])
        if not proc.waitForStarted(2500):
            self.render=None
            raise ValueError('Spuštění renderovacího procesu selhalo.')
        return str(path)


class Window(QMainWindow):
    approved=False
    dirty=False
    def closeEvent(self,event):
        if getattr(self.link,'reading',False):
            event.ignore()
            return
        if not self.approved and (self.dirty or self.link.render):
            self.link.event.emit('closing','')
            event.ignore()
            return
        if self.link.render:
            self.link.render.kill()
            self.link.render.waitForFinished(2500)
        event.accept()


if __name__=='__main__':
    app=QApplication(sys.argv)
    clock=ForegroundClock(app)
    app.setApplicationName('Dílna '+VERSION)
    win=Window()
    win.setWindowTitle('Dílna '+VERSION+' Professional   •   Návrh nábytku a interiérů')
    win.setWindowIcon(QIcon(str(WEB/'logo.svg')))
    win.setMinimumSize(980,600)
    try:
        win.link=Bridge(win)
    except OSError as exc:
        if CHECK:raise
        QMessageBox.critical(win,'Dílna · zápis zálohy',str(exc))
        sys.exit(1)
    win.setStyleSheet('QMainWindow, QWebEngineView { background: #191c21; }')
    def start_qt():
        global offline
        win.view=QWebEngineView(win)
        win.setCentralWidget(win.view)
        profile=QWebEngineProfile.defaultProfile()
        offline=Offline(profile)
        profile.setUrlRequestInterceptor(offline)
        page=Page(profile,win.view)
        page.setBackgroundColor(QColor('#191c21'))
        win.view.setPage(page)
        page.settings().setAttribute(QWebEngineSettings.LocalContentCanAccessRemoteUrls,False)
        page.settings().setAttribute(QWebEngineSettings.LocalContentCanAccessFileUrls,True)
        page.settings().setAttribute(QWebEngineSettings.JavascriptCanOpenWindows,False)
        win.view.setContextMenuPolicy(Qt.NoContextMenu)
        win.view.setAcceptDrops(False)
        channel=QWebChannel(page)
        def renderer_stopped(status,code):
            if win.approved or not win.isVisible():return
            if status==QWebEnginePage.RenderProcessTerminationStatus.NormalTerminationStatus:return
            # The dead page cannot handle the usual confirmation on close.
            # Leave the latest completed recovery file in the user's profile.
            win.approved=True
            if CHECK:
                write_json(TEST/'result.json',dict(result=dict(ok=False,error=f'WebEngine {status} {code}')))
                app.exit(4)
                return
            QMessageBox.critical(win,'Dílna · ukončení grafického procesu',
                f'Grafický proces se zastavil (kód {code}). Otevřete Dílnu znovu. '
                'Pokud se stihla vytvořit automatická záloha, nabídne se její obnovení. '
                'Poslední změny mohou chybět.')
            win.close()
        page.renderProcessTerminated.connect(renderer_stopped)
        channel.registerObject('desktop',win.link)
        page.setWebChannel(channel)
        win.view.setUrl(QUrl.fromLocalFile(str(WEB/'index.html')))

    def fallback(reason):
        global direct
        if not direct:return
        active=direct.activated
        direct.dispose()
        direct=None
        if CHECK:
            write_json(TEST/'result.json',dict(result=dict(ok=False,error=reason)))
            app.exit(4)
        elif active:
            win.approved=True
            QMessageBox.critical(win,'Dílna · zobrazení',
                'Zobrazení bylo ukončeno. Spusťte editor s přepínačem --safe-ui a otevřete poslední zálohu.\n'+reason)
            win.close()
        else:
            start_qt()

    direct=None
    use_direct=(sys.platform=='win32' and not any(arg in sys.argv for arg in ('--safe-ui','--qt','--d3d11'))
                and (not CHECK or '--webview' in sys.argv))
    if use_direct:
        from windows30 import WindowsView,library_path
        try:
            direct=WindowsView(win,library_path(ROOT,FROZEN),WEB,DATA)
        except (OSError,AttributeError) as error:
            if CHECK:raise
    if direct:
        win.view=offline=direct
        win.setCentralWidget(direct)
        direct.failed.connect(fallback,Qt.ConnectionType.QueuedConnection)
        app.aboutToQuit.connect(direct.dispose)
        QTimer.singleShot(0,direct.start)
    else:
        start_qt()
    if CHECK:
        win.resize(1550,910)
        win.move(-4200,20)
        win.show()
        QTimer.singleShot(2150000 if sys.argv[-1]=='endurance32' else 480000,lambda:app.exit(3))
    else:win.showMaximized()
    exit_code=app.exec()
    # Do not let another process reuse the recovery slot before our final write.
    win.link.pool.waitForDone()
    win.link.recovery_pool.waitForDone()
    win.link.file_pool.waitForDone()
    win.link.draft_lock.unlock()
    sys.exit(exit_code)
