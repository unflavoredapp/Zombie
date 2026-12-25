import math
import os
import random

import bmesh
import bpy
from mathutils import Euler, Vector

try:
    _HERE = os.path.dirname(os.path.abspath(__file__))
except NameError:
    _HERE = os.path.abspath("tools")
OUT = os.path.abspath(os.path.join(_HERE, "..", "public", "models"))
os.makedirs(OUT, exist_ok=True)
random.seed(9)


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.images, bpy.data.curves):
        for item in list(coll):
            coll.remove(item)


def make_image(name, size, paint):
    img = bpy.data.images.new(name, width=size, height=size, alpha=True)
    pixels = [0.0] * (size * size * 4)
    for y in range(size):
        for x in range(size):
            r, g, b, a = paint(x, y, size)
            i = (y * size + x) * 4
            pixels[i] = r
            pixels[i + 1] = g
            pixels[i + 2] = b
            pixels[i + 3] = a
    img.pixels = pixels
    img.pack()
    return img


def principled(name, color, roughness=0.7, metallic=0.0, image=None, alpha=False):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if image is not None:
        tex = nodes.new("ShaderNodeTexImage")
        tex.image = image
        links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        if alpha:
            links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
            mat.blend_method = "CLIP"
            mat.alpha_threshold = 0.35
            mat.shadow_method = "CLIP"
    return mat


def assign(obj, mat):
    if obj.data.materials:
        obj.data.materials[0] = mat
    else:
        obj.data.materials.append(mat)


def shade(obj):
    mesh = obj.data
    if hasattr(mesh, "use_auto_smooth"):
        mesh.use_auto_smooth = True
    for poly in mesh.polygons:
        poly.use_smooth = True


def box(name, size, loc, mat, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    assign(obj, mat)
    return obj


def cyl(name, radius, depth, loc, mat, rot=(0, 0, 0), verts=16):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    assign(obj, mat)
    shade(obj)
    return obj


def cone(name, r1, r2, depth, loc, mat, rot=(0, 0, 0), verts=12):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    assign(obj, mat)
    shade(obj)
    return obj


def plane(name, size, loc, mat, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_plane_add(size=1, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (size[0], size[1], 1)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    assign(obj, mat)
    return obj


def join(name, objects):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    obj = bpy.context.active_object
    obj.name = name
    bpy.ops.object.origin_set(type="ORIGIN_GEOMETRY", center="BOUNDS")
    # Drop the origin to the ground under the bounds.
    min_z = min((obj.matrix_world @ Vector(corner)).z for corner in obj.bound_box)
    obj.location.z -= min_z
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)
    return obj


def export_selected(path, objects):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
        for child in obj.children_recursive:
            child.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_yup=True,
    )


def bark_paint(x, y, size):
    n = ((x * 13 + y * 7) % 17) / 17
    groove = 0.55 + 0.25 * math.sin(x * 0.35) + 0.08 * n
    return (0.16 * groove, 0.11 * groove, 0.07 * groove, 1.0)


def needle_paint(x, y, size):
    # Dark pine spray: a central stem with short needles, transparent elsewhere.
    cx = size * 0.5
    stem = abs(x - cx) < 2.2 and 4 < y < size - 4
    needle = False
    shade = 0.0
    row = y // 3
    if 6 < y < size - 6:
        reach = size * (0.18 + 0.28 * (y / size))
        side = abs(x - cx)
        if side < reach and ((x + y * 2) % 3) < 2:
            needle = True
            shade = 0.08 + ((x * 5 + y) % 7) * 0.01
    if not stem and not needle:
        return (0, 0, 0, 0)
    if stem:
        return (0.05, 0.08, 0.04, 1.0)
    return (0.03, 0.07 + shade, 0.035, 1.0)


def paint_dirt(x, y, size):
    n = math.sin(x * 0.17) * math.cos(y * 0.13) * 0.5 + 0.5
    speck = ((x * 13 + y * 7) % 19) / 19
    rust = 0.18 if speck > 0.92 else 0.0
    v = 0.42 + n * 0.08 - rust
    return (v, v * 0.97, v * 0.9, 1.0)


def cloth_paint(x, y, size):
    weave = 0.04 if (x // 3 + y // 3) % 2 == 0 else 0.0
    v = 0.12 + weave
    return (v, v + 0.01, v + 0.015, 1.0)


def build():
    clear_scene()
    bark = make_image("bark", 256, bark_paint)
    needles = make_image("needles", 256, needle_paint)
    dirt = make_image("carpaint", 256, paint_dirt)
    cloth = make_image("sleeve", 128, cloth_paint)

    mat_bark = principled("Bark", (0.18, 0.12, 0.08), 0.92, image=bark)
    mat_needle = principled("Needles", (0.07, 0.16, 0.08), 0.85, image=needles, alpha=True)
    mat_paint = principled("CarPaint", (0.55, 0.53, 0.48), 0.48, 0.28, image=dirt)
    mat_glass = principled("Glass", (0.05, 0.07, 0.08), 0.12, 0.1)
    mat_glass.blend_method = "BLEND"
    mat_rubber = principled("Rubber", (0.03, 0.03, 0.03), 0.9)
    mat_metal = principled("Metal", (0.45, 0.47, 0.48), 0.32, 0.8)
    mat_rust = principled("Rust", (0.28, 0.12, 0.06), 0.78, 0.2)
    mat_dark = principled("Dark", (0.04, 0.04, 0.045), 0.55, 0.3)
    mat_wood = principled("Wood", (0.28, 0.18, 0.1), 0.8)
    mat_blade = principled("Blade", (0.75, 0.78, 0.8), 0.22, 0.9)
    mat_glove = principled("Glove", (0.05, 0.05, 0.05), 0.7)
    mat_sleeve = principled("Sleeve", (0.1, 0.1, 0.11), 0.86, image=cloth)
    mat_skin = principled("Skin", (0.45, 0.52, 0.4), 0.78)
    mat_shirt = principled("Shirt", (0.12, 0.14, 0.16), 0.9)
    mat_pants = principled("Pants", (0.08, 0.09, 0.1), 0.92)
    mat_lamp = principled("Lamp", (1.0, 0.86, 0.6), 0.3)
    bsdf = next(n for n in mat_lamp.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Emission Color"].default_value = (1.0, 0.82, 0.5, 1)
    bsdf.inputs["Emission Strength"].default_value = 6.0
    mat_cabin = principled("CabinWood", (0.32, 0.22, 0.13), 0.84, image=bark)
    mat_sign = principled("Sign", (0.82, 0.7, 0.28), 0.55)

    # Pine, origin at the trunk base. Blender Z-up.
    trunk = cone("Trunk", 0.28, 0.12, 8.4, (0, 0, 4.2), mat_bark, verts=10)
    cards = [trunk]
    for i in range(36):
        z = 2.1 + i * 0.19
        width = 2.9 - i * 0.055
        yaw = i * 0.85
        tilt = math.radians(62 + (i % 5) * 4)
        card = plane(f"Needles{i}", (width, 1.35), (0, 0, z), mat_needle, rot=(tilt, 0, yaw))
        cards.append(card)
        card2 = plane(f"NeedlesB{i}", (width * 0.8, 1.15), (0, 0, z + 0.08), mat_needle, rot=(tilt - 0.15, 0.1, yaw + 0.7))
        cards.append(card2)
    pine = join("Pine", cards)
    export_selected(os.path.join(OUT, "pine.glb"), [pine])

    # Broken sedan. Length along Y, nose toward -Y.
    parts = []
    parts.append(box("Body", (1.85, 4.3, 0.62), (0, 0, 0.62), mat_paint))
    parts.append(box("Cabin", (1.7, 1.9, 0.7), (0, 0.35, 1.22), mat_glass))
    parts.append(box("Roof", (1.62, 1.7, 0.08), (0, 0.4, 1.6), mat_paint))
    parts.append(box("Hood", (1.7, 1.45, 0.07), (0, -1.85, 1.28), mat_paint, rot=(math.radians(-62), 0, 0)))
    parts.append(box("Engine", (1.2, 0.9, 0.35), (0, -1.35, 0.95), mat_rust))
    parts.append(box("Bumper", (1.9, 0.16, 0.22), (0, -2.2, 0.42), mat_dark))
    parts.append(box("LampL", (0.32, 0.08, 0.16), (-0.62, -2.22, 0.72), mat_lamp))
    parts.append(box("LampR", (0.32, 0.08, 0.16), (0.62, -2.22, 0.72), mat_lamp))
    for sx in (-0.95, 0.95):
        for sy in (-1.35, 1.35):
            parts.append(cyl("Wheel", 0.34, 0.24, (sx, sy, 0.34), mat_rubber, rot=(0, math.radians(90), 0), verts=14))
            parts.append(cyl("Hub", 0.16, 0.26, (sx, sy, 0.34), mat_metal, rot=(0, math.radians(90), 0), verts=10))
    sedan_root = bpy.data.objects.new("Sedan", None)
    bpy.context.scene.collection.objects.link(sedan_root)
    for part in parts:
        part.parent = sedan_root
    export_selected(os.path.join(OUT, "sedan.glb"), [sedan_root])

    # Knife and right arm, built along +Y so the blade points forward after yup export... 
    # Export yup maps Blender +Y to glTF -Z? Blender yup export: +Y stays? 
    # Official exporter: Y-up means Blender Z becomes glTF Y, Blender -Y becomes glTF Z? 
    # We'll correct orientation in the game after loading.
    blade = box("Blade", (0.008, 0.28, 0.034), (0, 0.2, 0.03), mat_blade)
    tip = cone("Tip", 0.018, 0.0, 0.07, (0, 0.36, 0.03), mat_blade, rot=(math.radians(90), 0, math.radians(45)), verts=4)
    guard = box("Guard", (0.078, 0.016, 0.018), (0, 0.05, 0.02), mat_metal)
    handle = box("Handle", (0.028, 0.13, 0.026), (0, -0.03, 0.016), mat_wood)
    glove = box("Glove", (0.075, 0.11, 0.05), (0.005, -0.02, 0.0), mat_glove)
    sleeve = cyl("Sleeve", 0.038, 0.32, (0.01, -0.22, -0.03), mat_sleeve, rot=(math.radians(82), 0, 0), verts=12)
    knife = join("KnifeArm", [blade, tip, guard, handle, glove, sleeve])
    export_selected(os.path.join(OUT, "knife.glb"), [knife])

    # Pistol
    slide = box("Slide", (0.04, 0.2, 0.045), (0, 0.02, 0.04), mat_metal)
    frame = box("Frame", (0.036, 0.16, 0.03), (0, 0.0, 0.012), mat_dark)
    grip = box("Grip", (0.034, 0.05, 0.11), (0, -0.05, -0.05), mat_wood, rot=(math.radians(12), 0, 0))
    barrel = cyl("Barrel", 0.01, 0.05, (0, 0.14, 0.04), mat_metal, rot=(math.radians(90), 0, 0), verts=8)
    pglove = box("PGlove", (0.06, 0.08, 0.05), (0.0, -0.04, -0.04), mat_glove)
    psleeve = cyl("PSleeve", 0.042, 0.24, (0.02, -0.18, -0.06), mat_sleeve, rot=(math.radians(70), 0, 0), verts=10)
    pistol = join("PistolArm", [slide, frame, grip, barrel, pglove, psleeve])
    export_selected(os.path.join(OUT, "pistol.glb"), [pistol])

    # Rifle
    body = box("RifleBody", (0.045, 0.55, 0.07), (0, 0.05, 0.02), mat_dark)
    stock = box("Stock", (0.04, 0.2, 0.09), (0, -0.28, -0.01), mat_wood)
    rb = cyl("RifleBarrel", 0.012, 0.28, (0, 0.42, 0.03), mat_metal, rot=(math.radians(90), 0, 0), verts=8)
    mag = box("Mag", (0.03, 0.08, 0.12), (0, 0.02, -0.06), mat_dark)
    rglove = box("RGlove", (0.06, 0.09, 0.045), (0.01, -0.02, -0.02), mat_glove)
    rsleeve = cyl("RSleeve", 0.042, 0.26, (0.03, -0.2, -0.04), mat_sleeve, rot=(math.radians(74), 0, 0), verts=10)
    rifle = join("RifleArm", [body, stock, rb, mag, rglove, rsleeve])
    export_selected(os.path.join(OUT, "rifle.glb"), [rifle])

    # Walker
    torso = box("Torso", (0.38, 0.22, 0.55), (0, 0, 1.15), mat_shirt)
    head = cyl("Head", 0.13, 0.24, (0, 0.02, 1.58), mat_skin, verts=10)
    hips = box("Hips", (0.34, 0.2, 0.16), (0, 0, 0.82), mat_pants)
    leg_l = cyl("LegL", 0.07, 0.74, (-0.1, 0, 0.4), mat_pants, verts=8)
    leg_r = cyl("LegR", 0.07, 0.74, (0.1, 0, 0.4), mat_pants, verts=8)
    arm_l = cyl("ArmL", 0.05, 0.62, (-0.28, 0.12, 1.15), mat_skin, rot=(math.radians(70), 0, 0), verts=8)
    arm_r = cyl("ArmR", 0.05, 0.62, (0.28, 0.12, 1.15), mat_skin, rot=(math.radians(70), 0, 0), verts=8)
    walker = join("Walker", [torso, head, hips, leg_l, leg_r, arm_l, arm_r])
    export_selected(os.path.join(OUT, "walker.glb"), [walker])

    # Cabin shell, door gap on -Y.
    logs = []
    for i, z in enumerate((0.35, 0.85, 1.35, 1.85, 2.35)):
        logs.append(box(f"WallL{i}", (0.28, 8.0, 0.42), (-5.0, 0, z), mat_cabin))
        logs.append(box(f"WallR{i}", (0.28, 8.0, 0.42), (5.0, 0, z), mat_cabin))
        logs.append(box(f"WallB{i}", (10.2, 0.28, 0.42), (0, 4.0, z), mat_cabin))
        if i < 4:
            logs.append(box(f"FrontL{i}", (3.6, 0.28, 0.42), (-3.2, -4.0, z), mat_cabin))
            logs.append(box(f"FrontR{i}", (3.6, 0.28, 0.42), (3.2, -4.0, z), mat_cabin))
    roof = box("Roof", (11.0, 8.8, 0.18), (0, 0, 2.7), mat_wood)
    logs.append(roof)
    cabin = join("Cabin", logs)
    export_selected(os.path.join(OUT, "cabin.glb"), [cabin])

    # Billboard
    board = box("Board", (4.4, 0.12, 2.2), (0, 0, 2.5), mat_sign)
    post = box("Post", (0.16, 0.16, 2.4), (0, 0, 1.2), mat_wood)
    bill = join("Billboard", [board, post])
    export_selected(os.path.join(OUT, "billboard.glb"), [bill])

    # Road sign
    pole = cyl("Pole", 0.04, 2.1, (0, 0, 1.05), mat_metal, verts=8)
    diamond = box("Diamond", (0.7, 0.05, 0.7), (0, 0, 2.15), mat_sign, rot=(0, math.radians(45), 0))
    sign = join("Sign", [pole, diamond])
    export_selected(os.path.join(OUT, "sign.glb"), [sign])

    names = sorted(os.listdir(OUT))
    for name in names:
        path = os.path.join(OUT, name)
        print(name, os.path.getsize(path))


build()
