"""Render a PNG-built GLB in Blender."""
import math
import os
import sys

import bpy
from mathutils import Vector

GLB = sys.argv[sys.argv.index("--") + 1]
OUT = sys.argv[sys.argv.index("--") + 2]
os.makedirs(OUT, exist_ok=True)

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete()
bpy.ops.import_scene.gltf(filepath=GLB)

cam_data = bpy.data.cameras.new("Cam")
cam = bpy.data.objects.new("Cam", cam_data)
bpy.context.scene.collection.objects.link(cam)
bpy.context.scene.camera = cam
cam_data.lens = 70

light = bpy.data.lights.new("Key", "SUN")
light.energy = 2.6
sun = bpy.data.objects.new("Key", light)
sun.rotation_euler = (math.radians(50), 0, math.radians(25))
bpy.context.scene.collection.objects.link(sun)

world = bpy.data.worlds.new("Studio")
bpy.context.scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.18, 0.19, 0.20, 1)

scene = bpy.context.scene
scene.render.engine = "BLENDER_WORKBENCH"
scene.display.shading.light = "FLAT"
scene.display.shading.color_type = "TEXTURE"
scene.display.shading.show_specular_highlight = False
scene.render.resolution_x = 720
scene.render.resolution_y = 960
scene.render.image_settings.file_format = "PNG"

meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
mins = Vector((1e9, 1e9, 1e9))
maxs = Vector((-1e9, -1e9, -1e9))
for obj in meshes:
    for corner in obj.bound_box:
        world = obj.matrix_world @ Vector(corner)
        mins.x = min(mins.x, world.x)
        mins.y = min(mins.y, world.y)
        mins.z = min(mins.z, world.z)
        maxs.x = max(maxs.x, world.x)
        maxs.y = max(maxs.y, world.y)
        maxs.z = max(maxs.z, world.z)
center = (mins + maxs) * 0.5
size = maxs - mins
span = max(size.x, size.z, 0.4)
dist = span * 2.4

def aim(location):
    cam.location = location
    cam.rotation_euler = (center - cam.location).to_track_quat("-Z", "Y").to_euler()

# glTF front (+Z) imports as Blender -Y, and glTF up (+Y) imports as Blender +Z.
shots = {
    "front": Vector((center.x, center.y - dist, center.z)),
    "threequarter": Vector((center.x + dist * 0.72, center.y - dist * 0.7, center.z + span * 0.05)),
    "side": Vector((center.x + dist, center.y, center.z)),
}
print("bounds", tuple(mins), tuple(maxs), "center", tuple(center), flush=True)
for name, location in shots.items():
    aim(location)
    scene.render.filepath = os.path.join(OUT, f"zombie_{name}.png")
    bpy.ops.render.render(write_still=True)
    print("wrote", scene.render.filepath, flush=True)
