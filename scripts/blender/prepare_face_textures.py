"""Prepare face-only color textures from the supplied artwork (requires Pillow)."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

root=Path(__file__).resolve().parent
sheet=Image.open(root/'assets/chibi-reference.png').convert('RGB')
# Linear skin material converted to sRGB for the unpainted sides of the head.
def srgb(c):
    return round(255*(12.92*c if c<=.0031308 else 1.055*c**(1/2.4)-.055))
skin=tuple(srgb(c) for c in (.96,.72,.63))
for row,name in enumerate(('lumi','nori')):
    art=sheet.crop((0,row*512,512,(row+1)*512))
    mask=Image.new('L',(512,512))
    draw=ImageDraw.Draw(mask)
    # Only the face is sampled. Hair, hands, clothing and background stay geometric.
    draw.polygon([(158,173),(173,150),(213,142),(286,145),(332,162),
                  (354,188),(350,224),(332,243),(305,256),(280,256),
                  (259,252),(239,253),(207,254),(178,241),(160,216)],fill=255)
    mask=mask.filter(ImageFilter.GaussianBlur(4))
    base=Image.new('RGB',(512,512),skin)
    Image.composite(art,base,mask).save(root/'assets'/f'{name}-face.png')
