# SPDX-License-Identifier: GPL-3.0-or-later
# Blender script, run with factory settings in a separate process.
import json,math,sys
from pathlib import Path
import bpy
from mathutils import Vector

job=Path(sys.argv[-1])
request=json.loads((job/'job.json').read_text('utf8'))
settings=request['settings']
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=min(4096,max(1,int(settings['samples'])))
scene.cycles.use_denoising=settings['denoise']
scene.cycles.max_bounces=10
scene.cycles.transparent_max_bounces=10
scene.cycles.sample_clamp_indirect=6
if settings['gpu']:
    prefs=bpy.context.preferences.addons['cycles'].preferences
    for backend in ('OPTIX','CUDA','HIP','ONEAPI'):
        try:
            prefs.compute_device_type=backend
            prefs.get_devices()
            found=False
            for device in prefs.devices:
                device.use=device.type==backend
                found=found or device.use
            if found:
                scene.cycles.device='GPU'
                break
        except (TypeError,RuntimeError):continue

bpy.ops.import_scene.gltf(filepath=str(job/'scene.glb'))
world=bpy.data.worlds.new('Prostředí')
world.use_nodes=True
scene.world=world
tree=world.node_tree
env=tree.nodes.new('ShaderNodeTexEnvironment')
env.image=bpy.data.images.load(request['env'])
tree.links.new(env.outputs[0],tree.nodes['Background'].inputs[0])
tree.nodes['Background'].inputs[1].default_value=settings['ambient']
# A daylight backdrop for camera rays. Lighting and reflections keep the HDRI.
ray=tree.nodes.new('ShaderNodeLightPath')
mix=tree.nodes.new('ShaderNodeMixShader')
day=tree.nodes.new('ShaderNodeBackground')
day.inputs[0].default_value=(.82,.91,1.,1.)
day.inputs[1].default_value=2.2
tree.links.new(ray.outputs['Is Camera Ray'],mix.inputs[0])
tree.links.new(tree.nodes['Background'].outputs[0],mix.inputs[1])
tree.links.new(day.outputs[0],mix.inputs[2])
tree.links.new(mix.outputs[0],tree.nodes['World Output'].inputs[0])

def coord(v):
    x,y,z=v
    return Vector((x/1000,-z/1000,y/1000))

def light(kind,pos,power,size,color=(1,.86,.69),direction=(0,0,-1)):
    data=bpy.data.lights.new(kind,kind)
    data.energy=power
    data.color=color
    if kind=='AREA':
        data.shape='RECTANGLE'
        data.size=size[0]
        data.size_y=size[1]
    elif kind=='SUN':data.angle=math.radians(7)
    else:data.shadow_soft_size=.035
    obj=bpy.data.objects.new(kind,data)
    scene.collection.objects.link(obj)
    obj.location=pos
    obj.rotation_euler=Vector(direction).to_track_quat('-Z','Y').to_euler()
    return obj

az,alt=map(math.radians,[settings['azimuth'],settings['altitude']])
light('SUN',(0,0,9),settings['sun'],0,(1,.92,.79),(math.cos(az)*math.cos(alt),math.sin(az)*math.cos(alt),-math.sin(alt)))
for src in request['lights']:
    lamp=light(src['kind'],coord(src['pos']),src['power'],src['size'])
    lamp.rotation_euler.z=-math.radians(src['angle'])
if settings['light']:
    light('AREA',coord(request['center']),settings['light'],(2.6,2.2),(1,.94,.87))
camera=bpy.data.cameras.new('Pohled')
obj=bpy.data.objects.new('Pohled',camera)
scene.collection.objects.link(obj)
scene.camera=obj
obj.location=coord(request['eye'])
obj.rotation_euler=(coord(request['target'])-obj.location).to_track_quat('-Z','Y').to_euler()
camera.sensor_fit='VERTICAL'
camera.angle_y=math.radians(request['fov'])
if request.get('ortho'):
    camera.type='ORTHO'
    camera.ortho_scale=request['ortho']/1000
camera.clip_start=.01
scene.view_settings.exposure=settings['exposure']
scene.render.resolution_x=max(64,min(int(settings['width']),8192))
scene.render.resolution_y=max(64,min(int(settings['height']),8192))
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='JPEG' if request['ext']=='jpg' else 'PNG'
scene.render.filepath=request['output']
bpy.ops.render.render(write_still=True)

