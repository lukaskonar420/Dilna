"""Black-box editing smoke test of the actual local page and bridge.
Run with the project environment, from the repository root.
"""
import json,sys,tempfile
from pathlib import Path
sys.path.insert(0,str(Path('app').resolve()))
import main as studio
from PySide6.QtCore import QTimer,QUrl
from PySide6.QtWidgets import QApplication
from PySide6.QtWebEngineWidgets import QWebEngineView
from PySide6.QtWebEngineCore import QWebEngineProfile
from PySide6.QtWebChannel import QWebChannel

def run(folder):
    studio.DATA=Path(folder)
    studio.AUTO=studio.DATA/'obnova.dilna'
    app=QApplication([])
    win=studio.Window()
    win.view=QWebEngineView(win)
    win.setCentralWidget(win.view)
    profile=QWebEngineProfile.defaultProfile()
    blocker=studio.Offline(profile)
    profile.setUrlRequestInterceptor(blocker)
    page=studio.Page(profile,win.view)
    win.view.setPage(page)
    channel=QWebChannel(page)
    win.link=studio.Bridge(win)
    output=studio.DATA/'cancelled.png'
    win.link.destination=lambda *args:output
    channel.registerObject('desktop',win.link)
    page.setWebChannel(channel)
    win.move(-4200,0)
    win.resize(1450,900)
    win.show()
    script=Path('tests/desktop_flow.js').read_text('utf8')
    def start(ok):
        if not ok:app.exit(2)
        else:page.runJavaScript(script)
    def finish(result):
        if not result:return
        timer.stop()
        print(result)
        if result!='OK' or blocker.count:
            app.exit(1)
            return
        try:
            library=json.loads(win.link.library.read_text('utf8'))
            assert library['templates'][0]['item']['w']==800
            assert library['templates'][0]['thumbnail'].startswith('data:image/')
            assert len(library['schemes'])==len(library['favorites'])==1
            saved=studio.storage.read(studio.AUTO)
            assert saved['objects'][-1]['w']==800
            assert len(saved['room']['openings'])==2
            assert not output.exists()
            assert win.link.render is None
            assert (studio.DATA/'render.log').is_file()
        except Exception as e:
            print(e);app.exit(1)
        else:app.exit(0)
    page.loadFinished.connect(start)
    timer=QTimer()
    timer.timeout.connect(lambda:page.runJavaScript('window.flowResult||""',finish))
    timer.start(500)
    QTimer.singleShot(50000,lambda:app.exit(3))
    win.view.setUrl(QUrl.fromLocalFile(str(studio.WEB/'index.html')))
    try:
        return app.exec()
    finally:
        win.link.recovery_pool.waitForDone()
        win.link.file_pool.waitForDone()
        win.link.draft_lock.unlock()

if __name__=='__main__':
    with tempfile.TemporaryDirectory() as folder:
        sys.exit(run(folder))
