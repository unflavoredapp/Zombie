"""Pack Kenney CC0 survival props and build original loot models for the valley."""
import math
import os
import random

import bmesh
import bpy
from mathutils import Euler, Matrix

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VENDOR = os.path.join(ROOT, "tools", "vendor", "kenney-survival")
OUT = os.path.join(ROOT, "public", "models")
PREVIEW = "/tmp/prop-previews"
os.makedirs(OUT, exist_ok=True)
os.makedirs(PREVIEW, exist_ok=True)

# Kenney kit units are about one third of a meter. Scale into the valley.
KENNEY = {
    "rock-a": ("rock_a", 2.35),
    "rock-b": ("rock_b", 2.15),
    "rock-c": ("rock_c", 2.45),
    "tree-log": ("log", 2.55),
    "tree-log-small": ("log_small", 2.4),
    "tree-trunk": ("stump", 2.5),
    "barrel": ("barrel", 2.55),
    "barrel-open": ("barrel_open", 2.55),
    "box": ("crate", 2.35),
    "box-large": ("crate_large", 2.2),
    "campfire-pit": ("campfire", 4.4),
    "campfire-stand": ("campfire_stand", 3.6),
    "fence": ("fence", 2.35),
    "tent": ("tent", 3.7),
    "workbench": ("workbench", 3.35),
    "bedroll": ("bedroll", 2.6),
    "resource-planks": ("planks", 2.4),
    "resource-wood": ("woodpile", 2.8),
    "bucket": ("bucket", 2.5),
    "chest": ("chest", 2.5),
}


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.images, bpy.data.cameras, bpy.data.lights):
        for item in list(block):
            block.remove(item)


def grade_kenney_images():
    for img in bpy.data.images:
        if "colormap" not in img.name.lower() and img.name not in ("colormap", "colormap.png"):
            # Imported atlas keeps the file stem.
            if not img.name.lower().startswith("colormap"):
                continue
        if img.size[0] == 0:
            continue
        px = list(img.pixels)
        for i in range(0, len(px), 4):
            r, g, b = px[i], px[i + 1], px[i + 2]
            y = 0.30 * r + 0.55 * g + 0.15 * b
            px[i] = min(1.0, (r * 0.28 + y * 0.72) * 0.62)
            px[i + 1] = min(1.0, (g * 0.28 + y * 0.72) * 0.60)
            px[i + 2] = min(1.0, (b * 0.28 + y * 0.72) * 0.56)
        img.pixels = px
        img.pack()


def export_selected(path):
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
    )


def export_kenney():
    for src, (dest, scale) in KENNEY.items():
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(VENDOR, f"{src}.glb"))
        imported = [obj for obj in bpy.data.objects if obj not in before]
        grade_kenney_images()
        roots = [obj for obj in imported if obj.parent is None or obj.parent not in imported]
        for obj in roots:
            obj.scale = (scale, scale, scale)
        bpy.context.view_layer.update()
        bpy.ops.object.select_all(action="DESELECT")
        for obj in imported:
            obj.select_set(True)
            obj.hide_set(False)
        export_selected(os.path.join(OUT, f"{dest}.glb"))
        for obj in imported:
            bpy.data.objects.remove(obj, do_unlink=True)
        print(dest, os.path.getsize(os.path.join(OUT, f"{dest}.glb")), flush=True)


def image_from_pixels(name, width, height, pixels):
    img = bpy.data.images.new(name, width=width, height=height, alpha=True)
    img.pixels.foreach_set(pixels)
    img.pack()
    return img


def make_noise(name, rgb, variance=0.05, size=96):
    rng = random.Random(sum(ord(c) for c in name) + 3)
    px = [0.0] * (size * size * 4)
    for y in range(size):
        for x in range(size):
            n = (rng.random() - 0.5) * variance
            grain = math.sin((x * 0.4) + y * 0.11) * 0.015
            i = (y * size + x) * 4
            px[i] = max(0.0, min(1.0, rgb[0] + n + grain))
            px[i + 1] = max(0.0, min(1.0, rgb[1] + n * 0.8))
            px[i + 2] = max(0.0, min(1.0, rgb[2] + n * 0.55))
            px[i + 3] = 1.0
    return image_from_pixels(name, size, size, px)


def principled(name, image=None, roughness=0.7, metal=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metal
    if image:
        tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
        tex.image = image
        mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


class Builder:
    def __init__(self):
        self.bm = bmesh.new()
        self.uv = self.bm.loops.layers.uv.new("UVMap")

    def _faces(self, faces, mat_index):
        for face in faces:
            face.material_index = mat_index
            face.smooth = True

    def box(self, scale, loc, rot, mat_index):
        geom = bmesh.ops.create_cube(self.bm, size=1.0)
        matrix = Matrix.Translation(loc) @ Euler(rot).to_matrix().to_4x4() @ Matrix.Diagonal((scale[0], scale[1], scale[2], 1))
        bmesh.ops.transform(self.bm, matrix=matrix, verts=geom["verts"])
        faces = {f for v in geom["verts"] for f in v.link_faces}
        self._faces(faces, mat_index)
        for face in faces:
            for i, loop in enumerate(face.loops):
                loop[self.uv].uv = ((i % 2), (i // 2) % 2)

    def cylinder(self, radius_a, radius_b, depth, loc, rot, segments, mat_index):
        geom = bmesh.ops.create_cone(
            self.bm,
            cap_ends=True,
            cap_tris=False,
            segments=segments,
            radius1=radius_a,
            radius2=radius_b,
            depth=depth,
        )
        matrix = Matrix.Translation(loc) @ Euler(rot).to_matrix().to_4x4()
        bmesh.ops.transform(self.bm, matrix=matrix, verts=geom["verts"])
        faces = {f for v in geom["verts"] for f in v.link_faces}
        self._faces(faces, mat_index)
        for face in faces:
            for loop in face.loops:
                co = loop.vert.co
                loop[self.uv].uv = ((math.atan2(co.y, co.x) / math.tau) + 0.5, co.z * 0.4)

    def sphere(self, radius, loc, mat_index, segments=12):
        geom = bmesh.ops.create_uvsphere(self.bm, u_segments=segments, v_segments=max(6, segments // 2), radius=radius)
        bmesh.ops.translate(self.bm, vec=loc, verts=geom["verts"])
        faces = {f for v in geom["verts"] for f in v.link_faces}
        self._faces(faces, mat_index)

    def finish(self, name, materials):
        mesh = bpy.data.meshes.new(name)
        self.bm.to_mesh(mesh)
        self.bm.free()
        for mat in materials:
            mesh.materials.append(mat)
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        return obj


def sit_on_ground(obj):
    bpy.context.view_layer.update()
    min_z = min((obj.matrix_world @ vert.co).z for vert in obj.data.vertices)
    obj.location.z -= min_z
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)


def export_object(obj, filename):
    sit_on_ground(obj)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    path = os.path.join(OUT, filename)
    export_selected(path)
    print(filename, os.path.getsize(path), flush=True)
    bpy.data.objects.remove(obj, do_unlink=True)


def build_loot():
    rust = principled("Rust", make_noise("rust", (0.42, 0.16, 0.10)), 0.62, 0.18)
    dark = principled("Dark", make_noise("darkloot", (0.07, 0.07, 0.075)), 0.48, 0.35)
    steel = principled("Steel", make_noise("steelloot", (0.38, 0.40, 0.42)), 0.32, 0.78)
    wood = principled("Wood", make_noise("woodloot", (0.32, 0.20, 0.10)), 0.78)
    cloth = principled("Cloth", make_noise("clothloot", (0.62, 0.58, 0.48)), 0.9)
    white = principled("Wrap", make_noise("wrap", (0.78, 0.74, 0.66)), 0.84)
    olive = principled("Olive", make_noise("olive", (0.22, 0.26, 0.16)), 0.7)
    rubber = principled("Rubber", make_noise("rubber", (0.04, 0.04, 0.04)), 0.92)
    leather = principled("Leather", make_noise("leather", (0.28, 0.16, 0.09)), 0.8)
    brass = principled("Brass", make_noise("brass", (0.55, 0.42, 0.18)), 0.35, 0.7)
    tape_mat = principled("Tape", make_noise("tape", (0.62, 0.54, 0.32)), 0.55)
    ceramic = principled("Ceramic", make_noise("ceramic", (0.72, 0.68, 0.58)), 0.4)

    # Jerry can. Handle sits above the body.
    b = Builder()
    b.box((0.22, 0.38, 0.46), (0, 0, 0.24), (0, 0, 0), 0)
    b.box((0.16, 0.05, 0.05), (0, 0, 0.50), (0, 0, 0), 1)
    b.box((0.04, 0.05, 0.12), (-0.06, 0, 0.46), (0, 0, 0), 1)
    b.box((0.04, 0.05, 0.12), (0.06, 0, 0.46), (0, 0, 0), 1)
    b.cylinder(0.035, 0.035, 0.06, (0.08, 0.12, 0.50), (0, 0, 0), 10, 1)
    export_object(b.finish("Jerry", [rust, dark]), "loot_jerry.glb")

    b = Builder()
    b.box((0.42, 0.22, 0.18), (0, 0, 0.10), (0, 0, 0), 0)
    b.box((0.44, 0.24, 0.04), (0, 0, 0.20), (0, 0, 0), 1)
    b.box((0.10, 0.04, 0.05), (0, 0, 0.26), (0, 0, 0), 2)
    b.box((0.03, 0.03, 0.04), (-0.16, 0.08, 0.20), (0, 0, 0), 2)
    b.box((0.03, 0.03, 0.04), (0.16, 0.08, 0.20), (0, 0, 0), 2)
    export_object(b.finish("Toolbox", [rust, dark, steel]), "loot_toolbox.glb")

    b = Builder()
    b.box((0.28, 0.18, 0.20), (0, 0, 0.11), (0, 0, 0), 0)
    b.cylinder(0.025, 0.025, 0.05, (-0.07, 0.04, 0.23), (0, 0, 0), 10, 1)
    b.cylinder(0.025, 0.025, 0.05, (0.07, 0.04, 0.23), (0, 0, 0), 10, 2)
    b.box((0.18, 0.04, 0.02), (0, -0.02, 0.22), (0, 0, 0), 1)
    export_object(b.finish("Battery", [dark, steel, brass]), "loot_battery.glb")

    b = Builder()
    b.cylinder(0.34, 0.34, 0.16, (0, 0, 0.17), (math.pi / 2, 0, 0), 18, 0)
    b.cylinder(0.16, 0.16, 0.17, (0, 0, 0.17), (math.pi / 2, 0, 0), 14, 1)
    export_object(b.finish("Tire", [rubber, steel]), "loot_tire.glb")

    b = Builder()
    b.box((0.28, 0.16, 0.14), (0, 0, 0.08), (0, 0, 0), 0)
    b.box((0.29, 0.17, 0.03), (0, 0, 0.155), (0, 0, 0), 1)
    b.box((0.08, 0.03, 0.02), (0, 0, 0.18), (0, 0, 0), 1)
    export_object(b.finish("Ammo", [olive, dark]), "loot_ammo.glb")

    b = Builder()
    b.cylinder(0.07, 0.07, 0.16, (0, 0, 0.08), (0, math.pi / 2, 0), 14, 0)
    b.cylinder(0.074, 0.074, 0.03, (0, 0, 0.08), (0, math.pi / 2, 0), 14, 1)
    export_object(b.finish("Bandage", [white, rust]), "loot_bandage.glb")

    b = Builder()
    b.box((0.26, 0.18, 0.06), (0, 0, 0.04), (0, 0, 0.2), 0)
    b.box((0.22, 0.16, 0.05), (0.02, 0.01, 0.09), (0.1, 0, -0.15), 0)
    b.box((0.18, 0.14, 0.04), (-0.01, -0.01, 0.13), (-0.05, 0, 0.3), 0)
    export_object(b.finish("Cloth", [cloth]), "loot_cloth.glb")

    b = Builder()
    b.cylinder(0.07, 0.07, 0.045, (0, 0, 0.04), (0, 0, 0), 16, 0)
    b.cylinder(0.03, 0.03, 0.05, (0, 0, 0.04), (0, 0, 0), 12, 1)
    export_object(b.finish("Tape", [tape_mat, dark]), "loot_tape.glb")

    b = Builder()
    b.box((0.24, 0.16, 0.03), (0, 0, 0.025), (0.05, 0, 0.3), 0)
    b.box((0.18, 0.12, 0.025), (0.03, 0.02, 0.055), (-0.08, 0.1, -0.2), 0)
    export_object(b.finish("Leather", [leather]), "loot_leather.glb")

    b = Builder()
    b.cylinder(0.11, 0.11, 0.025, (0, 0, 0.03), (math.pi / 2, 0, 0), 16, 0)
    b.cylinder(0.07, 0.07, 0.03, (0, 0, 0.03), (math.pi / 2, 0, 0), 14, 1)
    export_object(b.finish("Belt", [rubber, steel]), "loot_belt.glb")

    b = Builder()
    b.cylinder(0.025, 0.018, 0.08, (-0.05, 0, 0.05), (0, 0, 0), 10, 0)
    b.cylinder(0.025, 0.018, 0.08, (0.05, 0.02, 0.05), (0.2, 0, 0), 10, 0)
    b.box((0.03, 0.03, 0.02), (-0.05, 0, 0.10), (0, 0, 0), 1)
    b.box((0.03, 0.03, 0.02), (0.05, 0.02, 0.10), (0, 0, 0), 1)
    export_object(b.finish("Plugs", [ceramic, steel]), "loot_plugs.glb")

    b = Builder()
    b.box((0.22, 0.08, 0.03), (0, 0, 0.03), (0.2, 0.1, 0.4), 0)
    b.box((0.16, 0.05, 0.025), (0.04, 0.03, 0.06), (-0.3, 0.2, -0.5), 0)
    b.cylinder(0.02, 0.02, 0.18, (-0.02, -0.02, 0.05), (1.2, 0.3, 0.4), 8, 1)
    b.box((0.08, 0.08, 0.02), (0.06, -0.04, 0.04), (0.4, 0, 0.8), 0)
    export_object(b.finish("Scrap", [steel, dark]), "loot_scrap.glb")

    b = Builder()
    b.cylinder(0.09, 0.09, 0.22, (0, 0, 0.12), (0, 0, 0), 14, 0)
    b.cylinder(0.03, 0.03, 0.05, (0.04, 0, 0.25), (0, 0, 0), 8, 1)
    b.box((0.03, 0.08, 0.02), (0, 0, 0.26), (0, 0, 0), 1)
    export_object(b.finish("Fuel", [rust, dark]), "loot_fuel.glb")

    b = Builder()
    b.box((0.26, 0.18, 0.12), (0, 0, 0.07), (0, 0, 0), 0)
    b.box((0.10, 0.04, 0.03), (0, 0, 0.15), (0, 0, 0), 1)
    b.box((0.20, 0.02, 0.02), (0, 0.08, 0.08), (0, 0, 0), 1)
    export_object(b.finish("Scrapkit", [steel, dark]), "loot_scrapkit.glb")

    b = Builder()
    for i, z in enumerate((0.03, 0.08, 0.13)):
        b.box((0.55, 0.12, 0.035), (0, 0.02 * i, z), (0, 0, 0.08 * (i - 1)), 0)
    export_object(b.finish("Wood", [wood]), "loot_wood.glb")


def preview_row():
    names = [
        "rock_a", "barrel", "log", "campfire", "tent", "workbench",
        "loot_jerry", "loot_toolbox", "loot_tire", "loot_ammo",
    ]
    clear_keep = []
    x = 0.0
    for name in names:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(OUT, f"{name}.glb"))
        imported = [obj for obj in bpy.data.objects if obj not in before]
        for obj in imported:
            if obj.parent is None:
                obj.location.x += x
        clear_keep.extend(imported)
        x += 2.4
    cam_data = bpy.data.cameras.new("PreviewCam")
    cam = bpy.data.objects.new("PreviewCam", cam_data)
    bpy.context.scene.collection.objects.link(cam)
    cam.location = (10.5, -14.0, 4.6)
    cam.rotation_euler = (math.radians(72), 0, math.radians(36))
    bpy.context.scene.camera = cam
    light = bpy.data.lights.new("PreviewSun", "SUN")
    light.energy = 2.6
    sun = bpy.data.objects.new("PreviewSun", light)
    sun.rotation_euler = (math.radians(50), 0, math.radians(24))
    bpy.context.scene.collection.objects.link(sun)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "TEXTURE"
    scene.render.resolution_x = 1400
    scene.render.resolution_y = 520
    scene.render.filepath = os.path.join(PREVIEW, "props.png")
    bpy.ops.render.render(write_still=True)
    print("preview", scene.render.filepath, flush=True)


def main():
    clear_scene()
    export_kenney()
    build_loot()
    preview_row()


main()
