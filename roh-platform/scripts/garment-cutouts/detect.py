import numpy as np, json, sys
from PIL import Image
from collections import deque
U='/root/.claude/uploads/7fa7cab2-72ed-5d47-8a36-114978b8711e/'
boards={'004':'6ab9ce0e-image.png','001':'ac3a77cd-image.png','002':'5b7bdb9d-image.png','003':'1b4cd3e2-image.png'}
S=4
out={}
for exp,f in boards.items():
    im=np.asarray(Image.open(U+f).convert('L')).astype(float)
    h,w=im.shape; g=im[:h//S*S,:w//S*S].reshape(h//S,S,w//S,S).mean(axis=(1,3))
    mask=g<62
    H,W=mask.shape; lab=np.zeros((H,W),int); comps=[]
    for y in range(H):
        for x in range(W):
            if mask[y,x] and not lab[y,x]:
                q=deque([(y,x)]); lab[y,x]=len(comps)+1; ys=[];xs=[]
                while q:
                    cy,cx=q.popleft(); ys.append(cy); xs.append(cx)
                    for dy,dx in ((1,0),(-1,0),(0,1),(0,-1)):
                        ny,nx=cy+dy,cx+dx
                        if 0<=ny<H and 0<=nx<W and mask[ny,nx] and not lab[ny,nx]:
                            lab[ny,nx]=len(comps)+1; q.append((ny,nx))
                comps.append((len(ys),min(xs)*S,min(ys)*S,(max(xs)+1)*S,(max(ys)+1)*S))
    big=sorted([c for c in comps if c[0]>3000],reverse=True)[:8]
    out[exp]=[c[1:] for c in big]
    print(exp,[ (c[0],)+c[1:] for c in big])
json.dump(out,open('boxes.json','w'))
