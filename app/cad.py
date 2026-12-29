"""Native B-rep operations. The display mesh is a disposable derivative."""
import base64, math, sys, tempfile
from pathlib import Path
from array import array
from OCP.gp import gp_Ax1,gp_Ax2,gp_Circ,gp_Dir,gp_Elips,gp_Pnt,gp_Trsf,gp_Vec
from OCP.BRepBuilderAPI import (BRepBuilderAPI_MakeEdge, BRepBuilderAPI_MakeFace,
    BRepBuilderAPI_MakePolygon,BRepBuilderAPI_MakeWire,BRepBuilderAPI_Transform)
from OCP.BRepPrimAPI import BRepPrimAPI_MakePrism, BRepPrimAPI_MakeRevol, BRepPrimAPI_MakeBox
from OCP.BRepAlgoAPI import BRepAlgoAPI_Cut,BRepAlgoAPI_Fuse,BRepAlgoAPI_Common
from OCP.BRepFilletAPI import BRepFilletAPI_MakeFillet,BRepFilletAPI_MakeChamfer
from OCP.BRepOffsetAPI import BRepOffsetAPI_ThruSections,BRepOffsetAPI_MakePipe
from OCP.BRepGProp import BRepGProp
from OCP.GProp import GProp_GProps
from OCP.BRepCheck import BRepCheck_Analyzer
from OCP.BRepMesh import BRepMesh_IncrementalMesh
from OCP.TopLoc import TopLoc_Location
from OCP.TopoDS import TopoDS
from OCP.TopAbs import TopAbs_EDGE, TopAbs_FACE, TopAbs_REVERSED
from OCP.TopExp import TopExp_Explorer
from OCP.BRep import BRep_Tool
from OCP.BRepAdaptor import BRepAdaptor_Curve
from OCP.GCPnts import GCPnts_QuasiUniformDeflection
from OCP.GC import GC_MakeArcOfCircle
from OCP.gp import gp_Pln
from OCP.TopTools import TopTools_ListOfShape
from OCP.BRepAlgoAPI import BRepAlgoAPI_Splitter
from OCP.BRepBndLib import BRepBndLib
from OCP.Bnd import Bnd_Box
from OCP.STEPControl import STEPControl_Reader,STEPControl_Writer,STEPControl_AsIs
from OCP.IFSelect import IFSelect_RetDone
from OCP.GeomAPI import GeomAPI_Interpolate
from OCP.TColgp import TColgp_HArray1OfPnt
from solver import solve,solve_circles


def positive(x):
    if not 0.001<x<=100000:
        raise ValueError('Rozměr musí být větší než 0,001 mm a nejvýše 100 m.')
    return float(x)


def wire(s,x=0.,y=0.,z=0.,scale=1.):
    kind=s.get('shape','rect')
    w,d=positive(s['w'])*scale,positive(s['d'])*scale
    if kind in ('circle','ellipse'):
        if kind=='circle':d=w
        axis=gp_Ax2(gp_Pnt(x+w/2,y+d/2,z),gp_Dir(0,0,1),gp_Dir(1,0,0) if w>=d else gp_Dir(0,1,0))
        c=gp_Circ(axis,w/2) if w==d else gp_Elips(axis,max(w,d)/2,min(w,d)/2)
        return BRepBuilderAPI_MakeWire(BRepBuilderAPI_MakeEdge(c).Edge()).Wire()
    if kind=='arc':
        a=gp_Pnt(x,y,z)
        b=gp_Pnt(x+w/2,y+d,z)
        c=gp_Pnt(x+w,y,z)
        arc=GC_MakeArcOfCircle(a,b,c).Value()
        return BRepBuilderAPI_MakeWire(BRepBuilderAPI_MakeEdge(arc).Edge(),
                                       BRepBuilderAPI_MakeEdge(c,a).Edge()).Wire()
    if kind=='polygon':
        n=s['sides']
        if not 3<=n<=256: raise ValueError('Počet stran musí být 3 až 256.')
        pts=[(w/2*(1+math.cos(i*math.tau/n)),d/2*(1+math.sin(i*math.tau/n))) for i in range(n)]
    elif kind in ('poly','spline'):
        pts=[(u*scale,v*scale) for u,v in s['points']]
    else:
        pts=[(0,0),(w,0),(w,d),(0,d)]
    if not 3<=len(pts)<=1500: raise ValueError('Profil potřebuje 3 až 1500 bodů.')
    if kind=='spline':
        poles=TColgp_HArray1OfPnt(1,len(pts))
        for i,(u,v) in enumerate(pts):poles.SetValue(i+1,gp_Pnt(x+u,y+v,z))
        fit=GeomAPI_Interpolate(poles,True,1e-6)
        fit.Perform()
        return BRepBuilderAPI_MakeWire(BRepBuilderAPI_MakeEdge(fit.Curve()).Edge()).Wire()
    if kind=='poly' and s.get('rounds'):
        return tangent_wire(pts,s['rounds'],x,y,z,scale)
    loop=BRepBuilderAPI_MakePolygon()
    for u,v in pts:loop.Add(gp_Pnt(x+u,y+v,z))
    loop.Close()
    return loop.Wire()


def tangent_wire(points,rounds,x,y,z,scale):
    def point(p):return gp_Pnt(x+p[0],y+p[1],z)
    def unit(p,q):
        length=math.dist(p,q)
        if length<1.e-6:raise ValueError('Nulová hrana obrysu.')
        return tuple((b-a)/length for a,b in zip(p,q))
    def advance(a,u,d):return tuple(v+t*d for v,t in zip(a,u))
    corners=[]
    for i,p in enumerate(points):
        radius=rounds.get(str(i),0)*scale
        if not radius:
            corners.append((p,None,p,0))
            continue
        positive(radius)
        u=unit(p,points[i-1])
        v=unit(p,points[(i+1)%len(points)])
        half=math.acos(min(1.,max(-1.,sum(a*b for a,b in zip(u,v)))))/2
        if not 1e-6<half<math.pi/2-1e-6:raise ValueError('V přímém nebo nulovém úhlu nelze vytvořit oblouk.')
        dist=radius/math.tan(half)
        bisector=unit((0,0),tuple(a+b for a,b in zip(u,v)))
        middle=advance(p,bisector,radius/math.sin(half)-radius)
        corners.append((advance(p,u,dist),middle,advance(p,v,dist),dist))
    path=BRepBuilderAPI_MakeWire()
    for i,(a,b,c,dist) in enumerate(corners):
        if dist+corners[i-1][3]>=math.dist(points[i],points[i-1])-1e-6:
            raise ValueError('Zaoblení se nevejde mezi sousední vrcholy. Zmenšete poloměr.')
        path.Add(BRepBuilderAPI_MakeEdge(point(corners[i-1][2]),point(a)).Edge())
        if b:
            arc=GC_MakeArcOfCircle(point(a),point(b),point(c)).Value()
            path.Add(BRepBuilderAPI_MakeEdge(arc).Edge())
    return path.Wire()


def face_of(w):
    f=BRepBuilderAPI_MakeFace(w,True).Face()
    if not BRepCheck_Analyzer(f).IsValid():
        raise ValueError('Obrys se kříží nebo obsahuje nulovou hranu.')
    return f


def transformed(body,tr):
    return BRepBuilderAPI_Transform(body,tr,True).Shape()


def features(body,op):
    code=op['op']
    x,y,z=op.get('x',0),op.get('y',0),op.get('z',0)
    if code in ('cut','add','common'):
        tool=BRepPrimAPI_MakePrism(face_of(wire(dict(op,sides=op.get('sides',6)),x,y,z)),gp_Vec(0,0,positive(op['h']))).Shape()
        builder={'cut':BRepAlgoAPI_Cut,'add':BRepAlgoAPI_Fuse,'common':BRepAlgoAPI_Common}[code]
        return builder(body,tool).Shape()
    if code=='split':
        index='xyz'.index(op.get('axis','x'))
        normal=[0,0,0]
        normal[index]=1
        ref=[0,0,0]
        ref[index]=x
        if op.get('keep') in ('low','high'):
            b=Bnd_Box()
            BRepBndLib.AddOptimal_s(body,b,False,False)
            lim=b.Get()
            lo=[a-1 for a in lim[:3]]
            hi=[a+1 for a in lim[3:]]
            if not lim[index]<x<lim[index+3]:raise ValueError('Řezná rovina je mimo těleso.')
            (hi if op['keep']=='low' else lo)[index]=x
            return BRepAlgoAPI_Common(body,BRepPrimAPI_MakeBox(gp_Pnt(*lo),gp_Pnt(*hi)).Shape()).Shape()
        plane=BRepBuilderAPI_MakeFace(gp_Pln(gp_Pnt(*ref),gp_Dir(*normal))).Face()
        args=TopTools_ListOfShape()
        args.Append(body)
        tools=TopTools_ListOfShape()
        tools.Append(plane)
        split=BRepAlgoAPI_Splitter()
        split.SetArguments(args)
        split.SetTools(tools)
        split.Build()
        if not split.IsDone(): raise ValueError('Řez rovinou se nezdařil.')
        return split.Shape()
    if code in ('fillet','chamfer'):
        tool=(BRepFilletAPI_MakeFillet if code=='fillet' else BRepFilletAPI_MakeChamfer)(body)
        it=TopExp_Explorer(body,TopAbs_EDGE)
        seen=set()
        while it.More():
            edge=TopoDS.Edge_s(it.Current())
            if hash(edge) not in seen:
                seen.add(hash(edge))
                if not op.get('edge') or op['edge']==len(seen):
                    tool.Add(positive(op['r']),edge)
            it.Next()
        tool.Build()
        if not tool.IsDone(): raise ValueError('Hranu nelze upravit. Zkuste menší poloměr.')
        return tool.Shape()
    tr=gp_Trsf()
    if code=='mirror':
        tr.SetMirror(gp_Ax2(gp_Pnt(x,0,0),gp_Dir(1,0,0)))
    elif code=='rotate':
        tr.SetRotation(gp_Ax1(gp_Pnt(x,y,0),gp_Dir(0,0,1)),math.radians(op['angle']))
    elif code=='move':tr.SetTranslation(gp_Vec(x,y,z))
    elif code in ('array','polar'):
        seed=body
        if not 2<=op['count']<=40:raise ValueError('Pro pole použijte 2 až 40 prvků.')
        for j in range(1,op['count']):
            if code=='array':tr.SetTranslation(gp_Vec(x*j,y*j,z*j))
            else:tr.SetRotation(gp_Ax1(gp_Pnt(x,y,0),gp_Dir(0,0,1)),math.radians(op['angle']*j))
            body=BRepAlgoAPI_Fuse(body,transformed(seed,tr)).Shape()
        return body
    else: raise ValueError('Operaci nelze rozpoznat.')
    return transformed(body,tr)


def sketch_profile(s):
    status=dict(free=0,extra=0,error=0)
    if s['shape'] in ('poly','spline'):
        s['points'],status=solve(s['points'],s.get('constraints',[]))
    if s.get('circles'):
        outline=s.get('points',[]) if s['shape']=='poly' else [(0,0),(s['w'],0),(s['w'],s['d']),(0,s['d'])]
        s['circles'],info=solve_circles(s['circles'],s.get('relations',[]),outline)
        for k in ('extra','free'):status[k]+=info[k]
        status['error']=max(status['error'],info['error'])
    return status


def preview(spec):
    s=dict(spec)
    status=sketch_profile(s)
    curves=edge_curves(wire(s),[0,0,0])
    return dict(curves=curves,status=status,circles=s.get('circles',[]),points=s.get('points'))


def step_source(data):
    raw=base64.b64decode(data.split(',')[-1],validate=True)
    if len(raw)>100*1024**2:raise ValueError('STEP přesahuje 100 MB.')
    with tempfile.TemporaryDirectory() as folder:
        path=Path(folder)/'base.step'
        path.write_bytes(raw)
        body=read_step(path)
    box=Bnd_Box()
    BRepBndLib.AddOptimal_s(body,box,False,False)
    tr=gp_Trsf()
    tr.SetTranslation(gp_Vec(*[-v for v in box.Get()[:3]]))
    return transformed(body,tr)


def build(spec):
    s=dict(spec)
    mode=s.get('mode','extrude')
    status=None
    if mode!='step':
        status=sketch_profile(s)
        h=positive(s['h'])
        path=wire(s)
        f=face_of(path)
    if mode=='step':
        body=step_source(s['stepData'])
    elif mode=='loft':
        loft=BRepOffsetAPI_ThruSections(True,False)
        loft.AddWire(path)
        upper=s.get('upper')
        if upper and upper.get('shape')!='same':loft.AddWire(wire(upper,s['dx'],s['dy'],h))
        else:loft.AddWire(wire(s,s['dx'],s['dy'],h,positive(s['scale'])))
        loft.Build()
        body=loft.Shape()
    elif mode=='revolve':
        axis=gp_Ax1(gp_Pnt(s['dx'],0,0),gp_Dir(0,1,0))
        body=BRepPrimAPI_MakeRevol(f,axis,math.radians(s['angle'])).Shape()
    elif mode=='sweep':
        line=BRepBuilderAPI_MakePolygon()
        spine=s.get('path') or [(0,0,h/2)]
        if len(spine)>120:raise ValueError('Příliš mnoho bodů dráhy.')
        for v in [(0,0,0),*spine,(s['dx'],s['dy'],h)]:line.Add(gp_Pnt(*v))
        body=BRepOffsetAPI_MakePipe(line.Wire(),f).Shape()
    else:body=BRepPrimAPI_MakePrism(f,gp_Vec(0,0,h)).Shape()
    openings=[a for a in s.get('circles',[]) if not a.get('guide')]
    if openings and mode!='extrude':raise ValueError('Kruhové otvory skici vyžadují extruzi. Případně zapněte konstrukční kružnice.')
    for c in openings:
        r=c['r']
        tool=wire(dict(shape='circle',w=2*r,d=2*r),c['x']-r,c['y']-r,-1)
        body=BRepAlgoAPI_Cut(body,BRepPrimAPI_MakePrism(face_of(tool),gp_Vec(0,0,h+2)).Shape()).Shape()
    if len(s['ops'])>100:raise ValueError('Příliš mnoho operací.')
    for i,op in enumerate(s['ops']):
        if op.get('disabled'):continue
        try:
            body=features(body,op)
            if body.IsNull() or not BRepCheck_Analyzer(body).IsValid() or volume(body)<1e-6:
                raise ValueError('Těleso je neplatné nebo prázdné.')
        except Exception as e:
            raise ValueError(f'Operace {i+1} selhala. Zkontrolujte rozměry a průnik těles. {str(e)[:100]}') from e
    if s.get('plane') in ('XZ','YZ'):
        tr=gp_Trsf()
        if s['plane']=='XZ':tr.SetValues(1,0,0,0,0,0,-1,0,0,1,0,0)
        else:tr.SetValues(0,0,1,0,1,0,0,0,0,1,0,0)
        body=transformed(body,tr)
    if volume(body)<=1e-6 or not BRepCheck_Analyzer(body).IsValid():
        raise ValueError('Neplatné těleso. Prověřte rovinu, osu a obrys.')
    return body,status,s.get('points')


def volume(shape):
    gp=GProp_GProps()
    BRepGProp.VolumeProperties_s(shape,gp)
    return abs(gp.Mass())


def edge_curves(shape,origin):
    """Match the feature edge numbering. Return local mm polylines, including seam edges."""
    it=TopExp_Explorer(shape,TopAbs_EDGE)
    curves=[]
    seen=set()
    count=0
    while it.More():
        edge=TopoDS.Edge_s(it.Current())
        it.Next()
        if hash(edge) in seen:continue
        seen.add(hash(edge))
        sample=[]
        if not BRep_Tool.Degenerated_s(edge):
            curve=BRepAdaptor_Curve(edge)
            pts=GCPnts_QuasiUniformDeflection(curve,.12)
            if pts.IsDone():
                count+=pts.NbPoints()
                if count>75000:return []
                for i in range(1,pts.NbPoints()+1):
                    pt=pts.Value(i)
                    sample.append([round(v-origin[j],5) for j,v in enumerate(pt.Coord())])
        curves.append(sample)
    return curves


def mesh(shape):
    b=Bnd_Box()
    BRepBndLib.AddOptimal_s(shape,b,False,False)
    limits=b.Get()
    dimensions=[limits[i+3]-limits[i] for i in range(3)]
    vertices=array('f')
    BRepMesh_IncrementalMesh(shape,0.12,False,0.16,True)
    it=TopExp_Explorer(shape,TopAbs_FACE)
    faces=[]
    while it.More():
        face=TopoDS.Face_s(it.Current())
        location=TopLoc_Location()
        m=BRep_Tool.Triangulation_s(face,location)
        if m:
            tr=location.Transformation()
            pts=[None]
            for i in range(1,m.NbNodes()+1):
                v=m.Node(i).Transformed(tr)
                pts.append((v.X()-limits[0],v.Y()-limits[1],v.Z()-limits[2]))
            if len(vertices)+9*m.NbTriangles()>9000000:raise ValueError('Příliš velká síť pro zobrazení.')
            for i in range(1,m.NbTriangles()+1):
                a,c,d=m.Triangle(i).Get()
                if face.Orientation()==TopAbs_REVERSED:c,d=d,c
                for index in (a,d,c):vertices.extend(pts[index])
            faces.append(len(vertices)//9)
        it.Next()
    if not vertices:raise ValueError('V tělese nejsou žádné plochy.')
    return dict(data=base64.b64encode(vertices).decode(),faces=faces,dimensions=dimensions,
                volume=volume(shape),curves=edge_curves(shape,limits))


def evaluate(spec):
    body,status,pts=build(spec)
    extras={}
    if spec.get('circles'):extras['circles']=preview(spec)['circles']
    return dict(**mesh(body),status=status,points=pts,**extras)


def read_step(path):
    reader=STEPControl_Reader()
    if reader.ReadFile(str(path))!=IFSelect_RetDone or not reader.TransferRoots():
        raise ValueError('STEP neobsahuje čitelné těleso.')
    return reader.OneShape()


def load_step(path):
    return mesh(read_step(path))


def write_step(path,spec):
    writer=STEPControl_Writer()
    writer.Transfer(build(spec)[0],STEPControl_AsIs)
    if writer.Write(str(path))!=IFSelect_RetDone:raise ValueError('Nelze zapsat STEP.')


def dxf_profiles(path):
    import ezdxf
    from ezdxf.path import make_path
    doc=ezdxf.readfile(path)
    scale=ezdxf.units.conversion_factor(doc.units,4) if doc.units else 1
    out=[]
    def add(layer,kind,pts):
        if 3<=len(pts)<=1500:
            points=[[v.x*scale,v.y*scale] for v in pts]
            out.append(dict(layer=layer,kind=kind,points=points))
    for entity in doc.modelspace().query('LWPOLYLINE POLYLINE CIRCLE ELLIPSE SPLINE'):
        path=make_path(entity)
        if path.is_closed:
            add(entity.dxf.layer,entity.dxftype(),list(path.flattening(.1/scale))[:-1])
    layers={}
    for entity in doc.modelspace().query('LINE ARC'):
        layers.setdefault(entity.dxf.layer,[]).append(list(make_path(entity).flattening(.1/scale)))
    for layer,segments in layers.items():
        if len(segments)>10000:continue
        while segments:
            loop=segments.pop(0)
            while segments and len(loop)<=1500 and loop[-1].distance(loop[0])>=1e-5:
                for i,seg in enumerate(segments):
                    if min(seg[0].distance(loop[-1]),seg[-1].distance(loop[-1]))<1e-5:
                        loop.extend(seg[1:] if seg[0].distance(loop[-1])<1e-5 else list(reversed(seg))[1:])
                        segments.pop(i)
                        break
                else:break
            if loop[-1].distance(loop[0])<1e-5:add(layer,'LINE / ARC',loop[:-1])
    if not out:raise ValueError('V DXF nebyla nalezena uzavřená křivka s nejvýše 1500 body.')
    return out


def load_dxf(path):
    return dxf_profiles(path)[0]['points']
