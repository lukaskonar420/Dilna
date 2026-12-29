"""Planar polygon constraints, distances in mm and angles in degrees."""
import math
import numpy as np


def solve(points, constraints):
    xy = np.asarray(points, dtype=float)
    if xy.ndim!=2 or xy.shape[1]!=2 or not (2 <= len(xy) <= 1500) or not np.isfinite(xy).all():
        raise ValueError('Neplatné body profilu.')
    if constraints and (len(points)>80 or len(constraints)>160):
        raise ValueError('Pro vazby zjednodušte profil na nejvýše 80 vrcholů a 160 vazeb.')
    if not constraints:
        return xy.tolist(),{'free':xy.size,'extra':0,'error':0}
    def residual(flat):
        p=flat.reshape(-1,2)
        out=[]
        for c in constraints:
            mode,i,j,v=c['kind'],c['i'],c.get('j',0),c.get('value',0)
            a,b=p[i],p[j]
            u=p[(i+1)%len(p)]-a
            w=p[(j+1)%len(p)]-b
            lu,lw=np.linalg.norm(u),np.linalg.norm(w)
            scale=max(1.,lu,lw)
            if mode=='h': out.append(u[1])
            elif mode=='v': out.append(u[0])
            elif mode=='length': out.append(lu-v)
            elif mode=='distance': out.append(np.linalg.norm(a-b)-v)
            elif mode=='same': out.append(lu-lw)
            elif mode=='parallel': out.append((u[0]*w[1]-u[1]*w[0])/scale)
            elif mode=='normal': out.append(u@w/scale)
            elif mode=='angle': out.append(math.remainder(math.atan2(u[1],u[0])-math.radians(v),math.tau)*max(lu,1))
            elif mode=='fixed': out.extend(a-np.array(c['at']))
            elif mode=='join': out.extend(a-b)
            elif mode=='sym': out.extend([a[0]+b[0]-2*v,a[1]-b[1]])
            else: raise ValueError('Neznámá vazba.')
        return np.asarray(out)
    x,status=least_squares(xy.ravel().copy(),residual)
    return x.reshape(-1,2).tolist(),status


def least_squares(x,residual):
    damper=1e-4
    def jac(x,r):
        return np.stack([(residual(x+e)-r)/1e-5 for e in np.eye(x.size)*1e-5],axis=1)
    for _ in range(60):
        r=residual(x)
        if np.max(abs(r))<1e-7: break
        j=jac(x,r)
        step=np.linalg.solve(j.T@j+damper*np.eye(x.size),-j.T@r)
        if np.linalg.norm(residual(x+step))<np.linalg.norm(r):
            x+=step
            damper=max(1e-10,damper*.3)
        else:
            damper*=10
    r=residual(x)
    error=float(np.max(abs(r)))
    if not math.isfinite(error) or error>1e-4:
        raise ValueError('Vazby jsou v konfliktu nebo řešič nekonverguje. Největší odchylka %.4g mm.'%error)
    rank=int(np.linalg.matrix_rank(jac(x,r),tol=1e-6))
    return x,dict(free=x.size-rank,extra=r.size-rank,error=error)

def solve_circles(circles,constraints,outline):
    """Solve 2D circle relations against one another and the solved contour."""
    if len(circles)>64 or len(constraints)>192:raise ValueError('Použijte nejvýše 64 kružnic a 192 vazeb.')
    x=np.array([[a['x'],a['y'],a['r']] for a in circles],dtype=float).ravel()
    if not np.isfinite(x).all():raise ValueError('Kružnice nemá konečné parametry.')
    def residual(x):
        values=x.reshape(-1,3)
        out=[]
        for c in constraints:
            mode=c['kind']
            a=values[c['i']]
            v=float(c.get('value',0))
            if mode=='radius':out.append(a[2]-v)
            elif mode=='center':out.extend(a[:2]-np.array(c['at']))
            elif mode=='edge':
                k=c['j']
                p=np.array(outline[k])
                u=np.array(outline[(k+1)%len(outline)])-p
                length=np.linalg.norm(u)
                if length<1.e-7:raise ValueError('Nelze navázat na nulovou hranu.')
                out.append(abs(u[0]*(a[1]-p[1])-u[1]*(a[0]-p[0]))/length-a[2])
            else:
                b=values[c['j']]
                delta=a[:2]-b[:2]
                if mode=='concentric':out.extend(delta)
                elif mode=='equalRadius':out.append(a[2]-b[2])
                elif mode=='tangent':out.append(np.linalg.norm(delta)-a[2]-b[2])
                elif mode=='internal':out.append(np.linalg.norm(delta)-abs(a[2]-b[2]))
                elif mode=='spacing':out.append(np.linalg.norm(delta)-v)
                elif mode=='row':out.append(a[1]-b[1])
                elif mode=='column':out.append(a[0]-b[0])
                else:raise ValueError('Neznámá vazba kružnic.')
        return np.asarray(out)
    status=dict(free=x.size,extra=0,error=0)
    if constraints:x,status=least_squares(x,residual)
    solution=[]
    for src,(a,b,r) in zip(circles,x.reshape(-1,3)):
        if not .001<r<=100000:raise ValueError('Poloměr kružnice musí být kladný.')
        solution.append(dict(src,x=float(a),y=float(b),r=float(r)))
    return solution,status
