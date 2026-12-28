import sys, glob, re, io, json, struct
import numpy as np, cv2
from PIL import Image
B='/tmp/dl/rb/Assets/Avatars/Professions/'
CELL={'body':(0,0,1024,1024),'head':(1024,0,1024,1024),'equipment':(0,1024,1024,512),'vest':(0,1536,1024,512),'helmet':(1024,1024,1024,512),'pistol':(1024,1536,512,512),'combat_knife':(1024,1536,512,512),'opacity':(1536,1536,512,512)}
# words, names, flags and unit badges come off: [x0,y0,x1,y1] of 2048, covered with plain cloth tape
OFF={'Military_Male_01':[(300,1085,416,1165),(285,1165,410,1262),(1636,1080,1780,1268)],'Military_Male_03':[(318,1022,434,1118),(300,1112,405,1212),(1618,1040,1768,1216)],'Military_Male_04':[(300,1085,416,1165),(285,1165,410,1262),(1636,1080,1780,1268)]}
o=np.zeros((2048,2048,3),np.uint8)
for p in glob.glob(B+sys.argv[1]+'/Textures/*_color*.tga'):
    part=re.sub(r'^[a-z]+\d+_','',p.split('/')[-1]); part=part[:part.index('_color')]
    x,y,w,h=CELL[part]; im=np.array(Image.open(p).convert('RGB')); f=im.shape[1]/2048
    if part=='body':
        for r in OFF.get(sys.argv[1],[]):
            x0,y0,x1,y1=[int(v*f) for v in r]; q=im[y0:y1,x0:x1].astype(np.int16); sat=q.max(2)-q.min(2); g=q.mean(2)
            m=np.zeros(im.shape[:2],np.uint8); mm=((sat>38)|(g<42)|(g>150)).astype(np.uint8); mm=cv2.dilate(mm,np.ones((7,7),np.uint8)); m[y0:y1,x0:x1]=mm*255
            im=cv2.inpaint(im,m,5,cv2.INPAINT_TELEA); n=np.random.default_rng(1).normal(0,5,(y1-y0,x1-x0,1)); im[y0:y1,x0:x1]=np.where(mm[...,None]>0,np.clip(im[y0:y1,x0:x1]+n,0,255),im[y0:y1,x0:x1]).astype(np.uint8)
        if sys.argv[1].startswith('Police'):
            q=im.astype(int); m=((q[...,0]-q[...,2]>28)&(q[...,0]<215)&(q[...,1]>60)).astype(np.uint8); z=np.zeros_like(m); z[500:960,780:1180]=1; m=cv2.dilate(m*z,np.ones((9,9),np.uint8)); im=cv2.inpaint(im,m*255,5,cv2.INPAINT_TELEA)
    if sys.argv[1].startswith('Police') and part!='head': im=np.clip(255*(im/255.0)**0.72*1.12,0,255).astype(np.uint8)
    o[y:y+h,x:x+w]=cv2.resize(im,(w,h),interpolation=cv2.INTER_AREA)
b=open('/tmp/bake/src/vest.glb','rb').read(); n=struct.unpack('<I',b[12:16])[0]; d=json.loads(b[20:20+n]); v=d['bufferViews'][d['images'][0]['bufferView']]; s=28+n+v.get('byteOffset',0)
im=np.array(Image.open(io.BytesIO(b[s:s+v['byteLength']])).convert('RGB')).astype(np.float32)
q=im[170:250,30:100]; im[156:242,200:272]=cv2.resize(q,(72,86)) # (a plain patch)
dark={'Police_Male_02':(0.62,0.62,0.6),'Military_Male_04':(0.8,0.84,0.76)}.get(sys.argv[1],(1,1,1))
if sys.argv[1].startswith('Police'): im=im*0.35+im.mean(2,keepdims=True)*0.65
x,y,w,h=CELL['vest']; o[y:y+h,x:x+w]=cv2.resize(np.clip(im*np.array(dark),0,255).astype(np.uint8),(w,h),interpolation=cv2.INTER_AREA)
Image.fromarray(o).save(sys.argv[2],quality=84,subsampling=1)
