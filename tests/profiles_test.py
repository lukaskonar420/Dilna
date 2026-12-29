import unittest,sys,tempfile,math,base64
from pathlib import Path
sys.path[:0]=['vendor','app']
import cad
from solver import solve_circles

class Profiles(unittest.TestCase):
    def setUp(self):
        self.body=dict(shape='poly',points=[[0,0],[600,0],[600,400],[0,400]],w=600,d=400,h=25,ops=[])

    def test_round_tangents(self):
        s=dict(self.body,rounds={'0':25,'1':40})
        r=cad.evaluate(s)
        self.assertAlmostEqual(r['volume'],25*(600*400-(25**2+40**2)*(1-math.pi/4)),places=4)
        self.assertEqual(len(cad.preview(s)['curves']),6)
        with self.assertRaises(ValueError):cad.build(dict(s,rounds={'0':501}))

    def test_circles_and_relations(self):
        c=[dict(x=90,y=91,r=29),dict(x=80,y=79,r=18,guide=True),dict(x=130,y=83,r=19,guide=True)]
        relations=[dict(kind='center',i=0,at=[90,90]),dict(kind='radius',i=0,value=30),
                   dict(kind='concentric',i=0,j=1),dict(kind='radius',i=1,value=20),
                   dict(kind='tangent',i=1,j=2),dict(kind='row',i=1,j=2),dict(kind='equalRadius',i=1,j=2)]
        result=cad.evaluate(dict(self.body,circles=c,relations=relations))
        self.assertAlmostEqual(result['volume'],25*(600*400-math.pi*30**2),places=3)
        self.assertAlmostEqual(result['circles'][2]['x'],130,places=5)
        with self.assertRaises(ValueError):solve_circles(c,relations+[dict(kind='radius',i=0,value=16)],[])
        solution,_=solve_circles(c,[dict(kind='edge',i=0,j=0),dict(kind='radius',i=0,value=20)],self.body['points'])
        self.assertAlmostEqual(solution[0]['y'],20,places=5)

    def test_independent_split(self):
        for i,k in enumerate('xyz'):
            s=dict(self.body,ops=[dict(op='split',axis=k,x=15,keep='low')])
            self.assertAlmostEqual(cad.evaluate(s)['dimensions'][i],15,places=5)
            s['ops'][0]['disabled']=True
            self.assertAlmostEqual(cad.evaluate(s)['volume'],600*400*25,places=4)

    def test_step_rework(self):
        with tempfile.TemporaryDirectory() as d:
            f=Path(d)/'before.step'
            cad.write_step(f,self.body)
            s=dict(mode='step',stepData=base64.b64encode(f.read_bytes()).decode(),ops=[dict(op='cut',shape='circle',x=120,y=110,z=-1,h=40,w=120,d=120)])
            out=Path(d)/'after.step'
            cad.write_step(out,s)
            self.assertAlmostEqual(cad.load_step(out)['volume'],25*(600*400-math.pi*60**2),places=3)

    def test_dxf_layers(self):
        import ezdxf
        with tempfile.TemporaryDirectory() as d:
            f=Path(d)/'loops.dxf'
            doc=ezdxf.new(units=ezdxf.units.CM)
            m=doc.modelspace()
            m.add_circle((1,2),1,dxfattribs={'layer':'otvor'})
            for a,b in [((0,0),(10,0)),((10,20),(10,0)),((10,20),(0,0))]:
                m.add_line(a,b,dxfattribs={'layer':'obrys'})
            doc.saveas(f)
            a,b=cad.dxf_profiles(f)
            self.assertEqual(a['layer'],'otvor')
            self.assertEqual(b['layer'],'obrys')
            self.assertEqual(b['points'][2],[100,200])

    def test_alternate_loft_and_sweep(self):
        r=cad.evaluate(dict(self.body,mode='loft',dx=0,dy=0,scale=1,upper=dict(shape='ellipse',w=420,d=270)))
        self.assertGreater(r['volume'],0)
        s=dict(self.body,mode='sweep',h=1000,dx=50,dy=40,path=[[0,0,500],[25,0,800]])
        self.assertGreater(cad.evaluate(s)['volume'],0)
