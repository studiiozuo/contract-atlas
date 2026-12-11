import numpy as np, json
from PIL import Image, ImageFilter
U='/root/.claude/uploads/7fa7cab2-72ed-5d47-8a36-114978b8711e/'
boards={'004':'6ab9ce0e-image.png','001':'ac3a77cd-image.png','002':'5b7bdb9d-image.png','003':'1b4cd3e2-image.png'}
boxes=json.load(open('boxes.json')); OUT='crops/'
def split(im, b):
    x0,y0,x1,y1=b; L=np.asarray(im.convert('L'))[y0:y1,x0:x1]<62
    prof=L.sum(axis=0); w=x1-x0; a,bb=int(w*0.35),int(w*0.65)
    cut=a+int(np.argmin(prof[a:bb])); return [(x0,y0,x0+cut,y1),(x0+cut,y0,x1,y1)]
def cutout(rgb):
    a=np.asarray(rgb).astype(int); r,g,b=a[...,0],a[...,1],a[...,2]
    lum=(r*299+g*587+b*114)//1000; sat=np.max(a,2)-np.min(a,2)
    cand=(lum>70)&(sat<40)            # grey board background
    bg=np.zeros_like(cand); bg[0,:]=cand[0,:];bg[-1,:]=cand[-1,:];bg[:,0]=cand[:,0];bg[:,-1]=cand[:,-1]
    while True:
        n=bg.copy(); n[1:]|=bg[:-1]; n[:-1]|=bg[1:]; n[:,1:]|=bg[:,:-1]; n[:,:-1]|=bg[:,1:]; n&=cand
        if (n==bg).all(): break
        bg=n
    alpha=Image.fromarray(np.where(bg,0,255).astype('uint8')).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1.2))
    # keep only the largest connected opaque region (drops neighbouring slivers, panels, labels)
    A=np.asarray(alpha)>128; d=A[::2,::2]; H,W=d.shape; lab=np.zeros((H,W),np.int32); best=(0,0); k=0
    from collections import deque
    for y in range(H):
        for x in range(W):
            if d[y,x] and not lab[y,x]:
                k+=1; lab[y,x]=k; q=deque([(y,x)]); n=0
                while q:
                    cy,cx=q.popleft(); n+=1
                    for ny,nx in ((cy+1,cx),(cy-1,cx),(cy,cx+1),(cy,cx-1)):
                        if 0<=ny<H and 0<=nx<W and d[ny,nx] and not lab[ny,nx]:
                            lab[ny,nx]=k; q.append((ny,nx))
                if n>best[0]: best=(n,k)
    keep=Image.fromarray(((lab==best[1])*255).astype('uint8')).resize(alpha.size,Image.NEAREST).filter(ImageFilter.MaxFilter(5))
    alpha=Image.fromarray(np.minimum(np.asarray(alpha),np.asarray(keep)).astype('uint8'))
    out=rgb.convert('RGBA'); out.putalpha(alpha); return out
res={}
for exp,f in boards.items():
    im=Image.open(U+f).convert('RGB'); bs=[]
    for b in boxes[exp]:
        bs+= split(im,b) if b[2]-b[0]>700 else [tuple(b)]
    if exp=='004':  # centre text panel sits between the hoodies; trim label row
        bs=[(16,16,480,578),(640,16,1100,578)]+[b for b in bs if b[1]>=400]
    bs=[b for b in bs if (b[2]-b[0])*(b[3]-b[1])>60000]
    top=sorted([b for b in bs if b[1]<400],key=lambda b:b[0])
    low=[b for b in bs if b[1]>=400]
    pants=sorted([b for b in low if b[0]<640],key=lambda b:b[0]); tees=sorted([b for b in low if b[0]>=640],key=lambda b:b[1])
    names=dict(zip(['hoodie-front','hoodie-back'],top)); names.update(zip(['pants-front','pants-back'],pants)); names.update(zip(['tee-front','tee-back'],tees))
    res[exp]={}
    for n,(x0,y0,x1,y1) in names.items():
        p=6; c=im.crop((max(0,x0-p),max(0,y0-p),min(im.width,x1+p),min(im.height,y1+p)))
        cut=cutout(c); bb=cut.getchannel('A').getbbox(); cut=cut.crop(bb)
        cut.save(f'{OUT}{exp}-{n}.png'); res[exp][n]=cut.size
    print(exp,res[exp])
