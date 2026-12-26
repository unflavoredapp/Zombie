"""Build textured forest assets inside Blender and export game GLBs."""
import math
import os
import random

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

OUT = "/workspace/public/models"
PREVIEW = "/tmp/model-previews"
os.makedirs(OUT, exist_ok=True)
os.makedirs(PREVIEW, exist_ok=True)


def clear_meshes():
    for obj in list(bpy.data.objects):
        if obj.type == "MESH":
            bpy.data.objects.remove(obj, do_unlink=True)
    for mesh in list(bpy.data.meshes):
        bpy.data.meshes.remove(mesh)
    for mat in list(bpy.data.materials):
        bpy.data.materials.remove(mat)
    for img in list(bpy.data.images):
        if img.name not in ("Render Result", "Viewer Node"):
            bpy.data.images.remove(img)


def image_from_pixels(name, width, height, pixels):
    img = bpy.data.images.new(name, width=width, height=height, alpha=True)
    img.pixels.foreach_set(pixels)
    img.pack()
    return img


def make_bark():
    w = h = 256
    px = [0.0] * (w * h * 4)
    rng = random.Random(7)
    for y in range(h):
        for x in range(w):
            ridge = math.sin(x * 0.41 + math.sin(y * 0.07) * 1.6) * 0.5 + 0.5
            crack = 1.0 if (x + int(math.sin(y * 0.18) * 4)) % 19 < 2 else 0.0
            shade = 0.18 + ridge * 0.2 + rng.random() * 0.05 - crack * 0.08
            i = (y * w + x) * 4
            px[i] = shade * 0.9
            px[i + 1] = shade * 0.64
            px[i + 2] = shade * 0.42
            px[i + 3] = 1.0
    return image_from_pixels("bark", w, h, px)


def make_needles():
    w = h = 512
    px = [0.0] * (w * h * 4)
    rng = random.Random(11)

    def stamp(x, y, col):
        x = int(x)
        y = int(y)
        if x < 0 or y < 0 or x >= w or y >= h:
            return
        i = (y * w + x) * 4
        px[i] = col[0]
        px[i + 1] = col[1]
        px[i + 2] = col[2]
        px[i + 3] = 1.0

    for bough in range(8):
        base = 36 + bough * 58
        for y in range(8, 508, 2):
            reach = int(16 + (y / 512) * 40)
            shade = 0.16 + rng.random() * 0.12
            col = (shade * 0.45, shade * 0.9, shade * 0.38)
            dark = (col[0] * 0.7, col[1] * 0.75, col[2] * 0.65)
            for t in range(reach):
                stamp(base, y, dark)
                stamp(base - t, y + t // 3, col if t % 2 == 0 else dark)
                stamp(base + t, y + t // 3, col if t % 2 else dark)
                if t % 3 == 0:
                    stamp(base - t, y + t // 3 + 1, col)
                    stamp(base + t, y + t // 3 + 1, col)
    return image_from_pixels("needles", w, h, px)


def make_noise(name, rgb, variance=0.06, size=128):
    rng = random.Random(sum(ord(c) for c in name))
    px = [0.0] * (size * size * 4)
    for y in range(size):
        for x in range(size):
            n = (rng.random() - 0.5) * variance
            grain = math.sin((x + y * 0.15) * 0.35) * 0.02
            i = (y * size + x) * 4
            px[i] = max(0.0, min(1.0, rgb[0] + n + grain))
            px[i + 1] = max(0.0, min(1.0, rgb[1] + n * 0.8))
            px[i + 2] = max(0.0, min(1.0, rgb[2] + n * 0.5))
            px[i + 3] = 1.0
    return image_from_pixels(name, size, size, px)


def principled(name, image=None, roughness=0.7, metal=0.0, alpha=False):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metal
    if image:
        tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
        tex.image = image
        mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        if alpha:
            mat.node_tree.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
            mat.blend_method = "CLIP"
            mat.alpha_threshold = 0.4
    return mat


class Builder:
    def __init__(self):
        self.bm = bmesh.new()
        self.uv = self.bm.loops.layers.uv.new("UVMap")

    def _faces(self, faces, mat_index):
        for face in faces:
            face.material_index = mat_index
            face.smooth = True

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
                loop[self.uv].uv = ((math.atan2(co.y, co.x) / math.tau) + 0.5, co.z * 0.35)

    def box(self, scale, loc, rot, mat_index):
        geom = bmesh.ops.create_cube(self.bm, size=1.0)
        matrix = Matrix.Translation(loc) @ Euler(rot).to_matrix().to_4x4() @ Matrix.Diagonal((scale[0], scale[1], scale[2], 1))
        bmesh.ops.transform(self.bm, matrix=matrix, verts=geom["verts"])
        faces = {f for v in geom["verts"] for f in v.link_faces}
        self._faces(faces, mat_index)
        for face in faces:
            for i, loop in enumerate(face.loops):
                loop[self.uv].uv = ((i % 2), (i // 2) % 2)

    def sphere(self, radius, loc, mat_index, segments=12):
        geom = bmesh.ops.create_uvsphere(self.bm, u_segments=segments, v_segments=max(6, segments // 2), radius=radius)
        bmesh.ops.translate(self.bm, vec=loc, verts=geom["verts"])
        faces = {f for v in geom["verts"] for f in v.link_faces}
        self._faces(faces, mat_index)
        for face in faces:
            for loop in face.loops:
                loop[self.uv].uv = (loop.vert.co.x, loop.vert.co.z)

    def card(self, loc, scale, rot, mat_index):
        verts = [
            self.bm.verts.new((-0.5 * scale[0], -0.5 * scale[1], 0)),
            self.bm.verts.new((0.5 * scale[0], -0.5 * scale[1], 0)),
            self.bm.verts.new((0.5 * scale[0], 0.5 * scale[1], 0)),
            self.bm.verts.new((-0.5 * scale[0], 0.5 * scale[1], 0)),
        ]
        face = self.bm.faces.new(verts)
        face.material_index = mat_index
        face.smooth = True
        uvs = ((0, 0), (1, 0), (1, 1), (0, 1))
        for loop, uv in zip(face.loops, uvs):
            loop[self.uv].uv = uv
        matrix = Matrix.Translation(loc) @ Euler(rot).to_matrix().to_4x4()
        bmesh.ops.transform(self.bm, matrix=matrix, verts=verts)

    def finish(self, name, materials):
        mesh = bpy.data.meshes.new(name)
        self.bm.to_mesh(mesh)
        self.bm.free()
        for mat in materials:
            mesh.materials.append(mat)
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        return obj


def build_pine(name, seed, bark, needles):
    rng = random.Random(seed)
    b = Builder()
    height = 16.4 + rng.random() * 1.8
    b.cylinder(0.26, 0.07, height, (0, 0, height * 0.5), (0, 0, 0), 14, 0)
    levels = 20
    for i in range(levels):
        z = 3.4 + i * ((height - 4.2) / levels)
        reach = 2.35 * (1.12 - i / (levels + 1.2))
        arms = 7 if i < 14 else 5
        for k in range(arms):
            ang = k * math.tau / arms + i * 0.51
            length = reach * (0.78 + rng.random() * 0.28)
            droop = math.radians(74 + (i % 3) * 3)
            b.cylinder(
                0.022,
                0.008,
                length,
                (math.cos(ang) * length * 0.4, math.sin(ang) * length * 0.4, z - 0.05),
                (droop, 0, ang),
                5,
                0,
            )
            for c in range(3):
                dist = 0.4 + c * (length / 3.2)
                loc = (math.cos(ang) * dist, math.sin(ang) * dist, z - 0.22 - c * 0.1)
                width = 1.05 - c * 0.06
                tall = 1.85 - c * 0.12
                b.card(loc, (width, tall), (math.radians(18), 0.1, ang + math.pi * 0.5), 1)
                b.card(loc, (width * 0.82, tall * 0.88), (math.radians(55), -0.25, ang + 0.4), 1)
    return b.finish(name, [bark, needles])


def build_rifle(steel, dark, wood, sleeve, glove):
    b = Builder()
    # Local -Y is the muzzle. Materials: 0 steel, 1 dark, 2 wood, 3 sleeve, 4 glove.
    b.cylinder(0.009, 0.008, 0.46, (0, -0.54, 0.018), (math.pi / 2, 0, 0), 18, 0)
    b.cylinder(0.008, 0.008, 0.24, (0, -0.4, 0.046), (math.pi / 2, 0, 0), 12, 1)
    b.cylinder(0.013, 0.012, 0.04, (0, -0.78, 0.018), (math.pi / 2, 0, 0), 12, 0)
    b.box((0.008, 0.014, 0.036), (0, -0.7, 0.048), (0, 0, 0), 0)
    b.box((0.004, 0.016, 0.03), (-0.012, -0.7, 0.046), (0, 0, 0), 0)
    b.box((0.004, 0.016, 0.03), (0.012, -0.7, 0.046), (0, 0, 0), 0)
    b.box((0.05, 0.22, 0.042), (0, -0.3, 0.01), (0, 0, 0), 2)
    b.box((0.042, 0.18, 0.016), (0, -0.3, 0.038), (0, 0, 0), 2)
    b.box((0.044, 0.3, 0.058), (0, -0.02, 0.01), (0, 0, 0), 1)
    b.box((0.04, 0.26, 0.014), (0, -0.01, 0.046), (0, 0, 0), 1)
    for i in range(12):
        b.box((0.042, 0.007, 0.005), (0, 0.09 - i * 0.018, 0.055), (0, 0, 0), 0)
    b.box((0.024, 0.03, 0.014), (0, 0.1, 0.058), (0, 0, 0), 1)
    b.box((0.008, 0.01, 0.012), (0, 0.1, 0.07), (0, 0, 0), 0)
    b.box((0.026, 0.046, 0.07), (0, -0.02, -0.055), (0.18, 0, 0), 1)
    b.box((0.026, 0.044, 0.07), (0, -0.045, -0.115), (0.55, 0, 0), 1)
    b.box((0.028, 0.034, 0.095), (0, 0.09, -0.055), (0.42, 0, 0), 2)
    b.box((0.036, 0.22, 0.062), (0, 0.26, -0.004), (0, 0, 0), 2)
    b.box((0.038, 0.018, 0.07), (0, 0.38, -0.008), (0, 0, 0), 1)
    b.box((0.07, 0.055, 0.028), (0.012, -0.28, -0.02), (0, 0, 0), 4)
    b.cylinder(0.03, 0.034, 0.24, (0.025, -0.12, -0.09), (1.2, 0.1, 0), 10, 3)
    b.box((0.05, 0.04, 0.07), (0.0, 0.09, -0.015), (0, 0, 0), 4)
    b.cylinder(0.032, 0.036, 0.22, (0.03, 0.22, -0.09), (1.1, -0.08, 0), 10, 3)
    return b.finish("Rifle", [steel, dark, wood, sleeve, glove])


def build_corpse(skin, jacket, pants, boot):
    b = Builder()
    b.cylinder(0.16, 0.18, 0.7, (0.0, 0.0, 0.16), (0.15, math.pi / 2, 0.2), 14, 1)
    b.box((0.42, 0.34, 0.16), (0.02, 0.0, 0.2), (0.1, 0, 0.15), 1)
    b.sphere(0.1, (0.46, 0.06, 0.13), 0, 16)
    b.sphere(0.09, (0.5, 0.05, 0.18), 2, 10)
    b.cylinder(0.045, 0.05, 0.1, (0.3, 0.03, 0.15), (0, math.pi / 2, 0), 8, 0)
    b.cylinder(0.042, 0.038, 0.4, (-0.02, 0.28, 0.12), (1.15, 0.2, 0.3), 8, 1)
    b.cylinder(0.042, 0.038, 0.38, (0.06, -0.26, 0.11), (1.3, -0.25, -0.15), 8, 1)
    b.sphere(0.038, (-0.16, 0.46, 0.08), 0, 8)
    b.sphere(0.038, (0.2, -0.42, 0.07), 0, 8)
    b.cylinder(0.055, 0.05, 0.52, (-0.42, 0.08, 0.1), (0.08, math.pi / 2, 0.12), 8, 2)
    b.cylinder(0.055, 0.05, 0.5, (-0.4, -0.09, 0.1), (-0.12, math.pi / 2, -0.2), 8, 2)
    b.box((0.16, 0.08, 0.07), (-0.72, 0.12, 0.05), (0, 0, 0), 3)
    b.box((0.16, 0.08, 0.07), (-0.68, -0.16, 0.05), (0, 0, 0.2), 3)
    return b.finish("Corpse", [skin, jacket, pants, boot])


def export_object(obj, path):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
    )


def ensure_camera():
    cam = bpy.data.objects.get("Camera")
    if cam is None:
        data = bpy.data.cameras.new("Camera")
        cam = bpy.data.objects.new("Camera", data)
        bpy.context.scene.collection.objects.link(cam)
    bpy.context.scene.camera = cam
    if bpy.data.objects.get("Key") is None:
        light = bpy.data.lights.new("Key", "SUN")
        light.energy = 2.4
        obj = bpy.data.objects.new("Key", light)
        obj.rotation_euler = (math.radians(48), 0, math.radians(25))
        bpy.context.scene.collection.objects.link(obj)
    scene = bpy.context.scene
    scene.render.resolution_x = 640
    scene.render.resolution_y = 420
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "TEXTURE"
    return cam


def preview(cam, keep, path, loc, rot):
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH":
            obj.hide_render = obj != keep
    cam.location = loc
    cam.rotation_euler = rot
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def main():
    clear_meshes()
    bark = principled("Bark", make_bark(), 0.92)
    needles = principled("Needles", make_needles(), 0.86, alpha=True)
    steel = principled("Steel", make_noise("steel", (0.22, 0.23, 0.24)), 0.3, 0.85)
    dark = principled("DarkSteel", make_noise("dark", (0.06, 0.065, 0.07)), 0.38, 0.6)
    wood = principled("Wood", make_noise("wood", (0.27, 0.14, 0.07)), 0.55)
    sleeve = principled("Sleeve", make_noise("sleeve", (0.06, 0.065, 0.07)), 0.88)
    glove = principled("Glove", make_noise("glove", (0.03, 0.03, 0.03)), 0.7)
    skin = principled("Skin", make_noise("skin", (0.4, 0.32, 0.26)), 0.68)
    jacket = principled("Jacket", make_noise("jacket", (0.27, 0.24, 0.16)), 0.84)
    pants = principled("Pants", make_noise("pants", (0.1, 0.11, 0.1)), 0.88)
    boot = principled("Boot", make_noise("boot", (0.05, 0.04, 0.035)), 0.78)

    pine = build_pine("Pine", 3, bark, needles)
    export_object(pine, os.path.join(OUT, "pine.glb"))
    pine_b = build_pine("PineB", 21, bark, needles)
    export_object(pine_b, os.path.join(OUT, "pine_b.glb"))
    rifle = build_rifle(steel, dark, wood, sleeve, glove)
    export_object(rifle, os.path.join(OUT, "rifle.glb"))
    corpse = build_corpse(skin, jacket, pants, boot)
    export_object(corpse, os.path.join(OUT, "corpse.glb"))

    cam = ensure_camera()
    preview(cam, pine, os.path.join(PREVIEW, "Pine.png"), (8.5, -11.5, 4.6), (math.radians(74), 0, math.radians(36)))
    preview(cam, rifle, os.path.join(PREVIEW, "Rifle.png"), (0.7, 0.85, 0.32), (math.radians(68), 0, math.radians(148)))
    preview(cam, corpse, os.path.join(PREVIEW, "Corpse.png"), (1.3, -1.5, 0.85), (math.radians(64), 0, math.radians(38)))
    for name in ("pine.glb", "pine_b.glb", "rifle.glb", "corpse.glb"):
        path = os.path.join(OUT, name)
        print(name, os.path.getsize(path), flush=True)


main()
