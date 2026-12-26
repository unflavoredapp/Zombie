"""Bake the Sketchfab zombie into the in-game walker GLB.

Run with:
  blender -b -P tools/pack_walker.py
"""
import math
import os
import bpy
from mathutils import Matrix, Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "tools", "source", "zombie_jungle_jim.glb")
OUT = os.path.join(ROOT, "public", "models", "walker.glb")
TARGET_TRIS = 9000
TARGET_HEIGHT = 1.78

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete()
bpy.ops.import_scene.gltf(filepath=SRC)

meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
bpy.ops.object.select_all(action="DESELECT")
for obj in meshes:
    obj.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
if len(meshes) > 1:
    bpy.ops.object.join()
body = bpy.context.view_layer.objects.active
body.name = "Walker"

# The imported face looks toward +X. Rotate so the face looks toward Blender -Y,
# which exports as glTF +Z and matches the direction the game turns a walker.
body.data.transform(Matrix.Rotation(math.radians(-90), 4, "Z"))
body.data.update()


def bounds(obj):
    mins = Vector((1e9, 1e9, 1e9))
    maxs = Vector((-1e9, -1e9, -1e9))
    for corner in obj.bound_box:
        world = obj.matrix_world @ Vector(corner)
        mins = Vector((min(mins.x, world.x), min(mins.y, world.y), min(mins.z, world.z)))
        maxs = Vector((max(maxs.x, world.x), max(maxs.y, world.y), max(maxs.z, world.z)))
    return mins, maxs


mins, maxs = bounds(body)
scale = TARGET_HEIGHT / (maxs.z - mins.z)
body.scale = (scale, scale, scale)
bpy.context.view_layer.objects.active = body
body.select_set(True)
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
mins, maxs = bounds(body)
body.location.x -= (mins.x + maxs.x) * 0.5
body.location.y -= (mins.y + maxs.y) * 0.5
body.location.z -= mins.z
bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)

tris = sum(len(poly.vertices) - 2 for poly in body.data.polygons)
mod = body.modifiers.new("Decimate", "DECIMATE")
mod.ratio = min(1.0, TARGET_TRIS / max(tris, 1))
bpy.ops.object.modifier_apply(modifier=mod.name)

mins, maxs = bounds(body)
body.location.z -= mins.z
body.location.x -= (mins.x + maxs.x) * 0.5
body.location.y -= (mins.y + maxs.y) * 0.5
bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)

for mat in body.data.materials:
    if mat:
        mat.use_backface_culling = False

bpy.ops.object.select_all(action="DESELECT")
body.select_set(True)
bpy.context.view_layer.objects.active = body
bpy.ops.export_scene.gltf(
    filepath=OUT,
    export_format="GLB",
    use_selection=True,
    export_apply=True,
    export_texcoords=True,
    export_normals=True,
    export_materials="EXPORT",
    export_yup=True,
)
print("wrote", OUT, "tris", sum(len(poly.vertices) - 2 for poly in body.data.polygons))
