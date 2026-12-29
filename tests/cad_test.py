import unittest,sys,tempfile,math
from pathlib import Path
sys.path[:0]=['vendor','app']
import cad
from solver import solve

class Solids(unittest.TestCase):
    def setUp(self):
        self.base=dict(shape='rect',w=600,d=400,h=25,dx=-100,dy=50,scale=.65,angle=270,ops=[])

    def test_feature_rebuild(self):
        self.base['ops']=[dict(op='cut',shape='circle',x=120,y=80,z=-1,w=90,d=90,h=30)]
        for width in (600,800):
            r=cad.evaluate(dict(self.base,w=width))
            self.assertAlmostEqual(r['volume'],25*(width*400-math.pi*45**2),places=4)
            self.assertAlmostEqual(r['dimensions'][0],width)
            self.assertGreater(len(r['data']),1000)

    def test_variants(self):
        for mode in ('sweep','loft','revolve','extrude'):
            self.assertGreater(cad.evaluate(dict(self.base,mode=mode))['volume'],0)
        for op in ('fillet','chamfer','move','rotate','mirror','array','polar','add','common'):
            args=dict(op=op,r=3,angle=75,count=2,x=610 if op=='array' else 40,y=25,z=10,d=80,w=80,h=50)
            with self.subTest(op=op):
                self.assertGreater(cad.evaluate(dict(self.base,ops=[args]))['volume'],0)

    def test_solver(self):
        pts=[[0,0],[90,1],[90,40],[0,40]]
        cs=[dict(kind='fixed',i=0,at=[0,0]),dict(kind='h',i=0),dict(kind='length',i=0,value=100)]
        r,status=solve(pts,cs+[cs[-1]])
        self.assertAlmostEqual(r[1][0],100,places=5)
        self.assertEqual(status['extra'],1)
        with self.assertRaises(ValueError):solve(pts,cs+[dict(cs[-1],value=125)])

    def test_step(self):
        with tempfile.TemporaryDirectory() as d:
            f=Path(d)/'body.step'
            cad.write_step(f,self.base)
            self.assertAlmostEqual(cad.load_step(f)['volume'],600*400*25,places=3)

    def test_curves_and_split(self):
        arc=cad.evaluate(dict(self.base,shape='arc',w=120,d=60))
        self.assertAlmostEqual(arc['volume'],math.pi*60**2*25/2,places=3)
        self.assertGreater(len(arc['curves']),2)
        split=cad.evaluate(dict(self.base,ops=[{'op':'split','x':300}]))
        self.assertAlmostEqual(split['volume'],600*400*25,places=3)
        self.assertGreater(len(split['faces']),6)

    def test_dxf(self):
        import ezdxf
        with tempfile.TemporaryDirectory() as d:
            f=Path(d)/'profile.dxf'
            doc=ezdxf.new(units=ezdxf.units.CM)
            doc.modelspace().add_lwpolyline([(0,0),(60,0),(40,25),(0,25)],close=True)
            doc.saveas(f)
            pts=cad.load_dxf(f)
            self.assertAlmostEqual(pts[1][0],600)
            self.assertEqual(len(pts),4)
