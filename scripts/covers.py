# Unit covers (writes src/covers.js; run: python3 scripts/covers.py). Line-art edition: a thin ink outline over white, colour in a few places,
# a two-tone gradient per subject, and fills set slightly off their outlines.
import json, math
INK = '#2A2A2A'
L = f'fill="none" stroke="{INK}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"'
W = f'fill="#FFFFFF" stroke="{INK}" stroke-width="1.8" stroke-linejoin="round"'
def shades(base):  # kept for the Today mockup's card tints
    h=lambda c:[int(c[i:i+2],16) for i in (1,3,5)]
    m=lambda a,b,q:'#'+''.join(f'{round(x+(y-x)*q):02x}' for x,y in zip(h(a),h(b)))
    return dict(bg=m(base,'#FBF9F4',.88))
def ln(d): return f'<path d="{d}" {L}/>'
def shadow(cx=160, rx=64, y=178): return f'<ellipse cx="{cx}" cy="{y}" rx="{rx}" ry="5" fill="#161616" opacity=".07"/>'
def gear(cx, cy, R, n, fill):
    pts=[]
    for i in range(n*4):
        a=2*math.pi*i/(n*4); r=R if i%4 in (1,2) else R*0.8
        pts.append(f'{cx+r*math.cos(a):.1f},{cy+r*math.sin(a):.1f}')
    return f'<polygon points="{" ".join(pts)}" fill="{fill}" stroke="{INK}" stroke-width="1.8" stroke-linejoin="round"/>'

S = {}
def scene(name):
    def d(fn): S[name]=fn; return fn
    return d
# Each scene gets G (gradient url), a (deep colour), b (light colour).
@scene('Biology')
def _(G,a,b): return (shadow(160,56) +
  f'<rect x="112" y="160" width="96" height="14" rx="6" fill="{G}" stroke="{INK}" stroke-width="1.8"/>' +
  ln('M188 160 C206 132 206 98 182 78') + ln('M162 126 V160') +
  f'<rect x="118" y="118" width="78" height="9" rx="3" {W}/>' + ln('M140 114 H162') +
  f'<g transform="rotate(-24 150 76)"><rect x="139" y="76" width="22" height="30" rx="3" fill="{G}"/><rect x="139" y="42" width="22" height="64" rx="4" {L}/><rect x="134" y="30" width="32" height="12" rx="3" {W}/></g>' +
  f'<circle cx="204" cy="110" r="9" fill="{b}"/><circle cx="200" cy="106" r="9" {L}/>')
@scene('Chemistry')
def _(G,a,b): return (shadow(160,58) +
  f'<path d="M114.7 128 Q137 120 160 128 T205.3 128 A46 46 0 0 1 114.7 128 Z" fill="{G}"/>' +
  ln('M150 36 V75 A46 46 0 1 0 170 75 V36') + ln('M144 36 H176') + ln('M114.7 128 Q137 120 160 128 T205.3 128') +
  f'<circle cx="146" cy="146" r="6" {W}/><circle cx="174" cy="140" r="4" fill="#FFFFFF"/><circle cx="166" cy="104" r="7" fill="{b}"/><circle cx="162" cy="100" r="7" {L}/>' +
  f'<g transform="rotate(16 228 104)"><rect x="220" y="104" width="16" height="44" rx="8" fill="{b}"/><rect x="220" y="62" width="16" height="86" rx="8" {L}/><path d="M216 62 H240" {L}/></g>')
@scene('Physics')
def _(G,a,b): return (
  ''.join(f'<ellipse cx="160" cy="100" rx="76" ry="26" transform="rotate({r} 160 100)" {L}/>' for r in (0,60,-60)) +
  f'<circle cx="166" cy="104" r="17" fill="{b}"/><circle cx="160" cy="100" r="17" fill="{G}" stroke="{INK}" stroke-width="1.8"/>' +
  f'<circle cx="236" cy="100" r="7" fill="{a}" stroke="{INK}" stroke-width="1.8"/><circle cx="122" cy="34" r="7" fill="{b}" stroke="{INK}" stroke-width="1.8"/><circle cx="122" cy="166" r="7" {W}/>')
@scene('Earth and space')
def _(G,a,b): return (
  f'<g transform="rotate(-16 150 106)"><path d="M66 106 A84 18 0 0 1 234 106" {L}/></g>' +
  f'<circle cx="150" cy="106" r="44" fill="{G}" stroke="{INK}" stroke-width="1.8"/>' + ln('M112 90 C130 98 150 86 172 94 S188 92 192 90') + ln('M110 120 C128 126 152 116 188 124') +
  f'<g transform="rotate(-16 150 106)"><path d="M66 106 A84 18 0 0 0 234 106" fill="none" stroke="{INK}" stroke-width="5" stroke-linecap="round" opacity="0"/><path d="M66 106 A84 18 0 0 0 234 106" {L}/></g>' +
  f'<circle cx="244" cy="54" r="12" fill="{b}"/><circle cx="240" cy="50" r="12" {L}/>' +
  ''.join(ln(f'M{x-5} {y} h10 M{x} {y-5} v10') for x,y in ((84,48),(270,140),(210,30))))
@scene('Environmental science')
def _(G,a,b): return (
  f'<circle cx="226" cy="58" r="20" fill="{b}"/><circle cx="220" cy="52" r="20" {L}/>' +
  f'<path d="M84 170 Q160 118 236 170 Z" fill="{G}" stroke="{INK}" stroke-width="1.8" stroke-linejoin="round"/>' + ln('M160 146 V92') +
  f'<path d="M160 116 C136 116 120 100 118 80 C140 80 158 94 160 116 Z" fill="{a}" stroke="{INK}" stroke-width="1.8"/>' +
  f'<path d="M160 100 C178 96 196 80 198 60 C176 62 160 78 160 100 Z" {W}/>' + ln('M160 100 L186 72'))
@scene('Literature')
def _(G,a,b): return (shadow(160,72) +
  f'<path d="M90 158 Q126 150 160 164 Q194 150 230 158 V166 Q194 158 160 172 Q126 158 90 166 Z" fill="{G}" stroke="{INK}" stroke-width="1.8" stroke-linejoin="round"/>' +
  f'<path d="M160 62 Q128 46 96 52 V150 Q128 146 160 160 Z" {W}/><path d="M160 62 Q192 46 224 52 V150 Q192 146 160 160 Z" {W}/>' +
  f'<path d="M104 112 Q130 108 152 116 V146 Q128 138 104 142 Z" fill="{b}"/>' +
  ''.join(ln(f'M{x1} {y} Q{(x1+x2)/2} {y-4} {x2} {y+3}') for x1,x2,y in ((106,150,70),(106,150,84),(106,140,98),(170,214,70),(170,214,84),(170,214,98),(170,200,112))) +
  f'<path d="M196 50 V80 L203 73 L210 80 V48" fill="{a}" stroke="{INK}" stroke-width="1.8" stroke-linejoin="round"/>')
@scene('Writing')
def _(G,a,b): return (shadow(150,56) +
  f'<g transform="rotate(-6 150 104)"><rect x="104" y="34" width="96" height="134" rx="6" {W}/>' + ''.join(ln(f'M118 {y} H{186 if i%3 else 168}') for i,y in enumerate(range(58,150,16))) + '</g>' +
  f'<g transform="rotate(38 206 92)"><rect x="194" y="24" width="24" height="96" rx="11" fill="{G}" stroke="{INK}" stroke-width="1.8"/><rect x="194" y="56" width="24" height="10" fill="{b}" stroke="{INK}" stroke-width="1.8"/><path d="M196 120 L206 150 L216 120 Z" {W}/>' + ln('M206 132 V144') + '</g>')
@scene('World languages')
def _(G,a,b): return (shadow(140,50) +
  f'<circle cx="140" cy="112" r="52" {W}/>' +
  f'<path d="M108 82 C122 74 138 82 132 96 C126 108 110 104 104 96 Z M146 120 C160 112 178 120 176 136 C172 150 152 150 146 138 Z" fill="{G}"/>' +
  f'<ellipse cx="140" cy="112" rx="22" ry="52" {L}/>' + ln('M88 112 H192') + f'<circle cx="140" cy="112" r="52" {L}/>' +
  f'<rect x="188" y="38" width="88" height="46" rx="12" fill="{b}" transform="translate(5 5)"/>' +
  f'<path d="M200 38 H264 A12 12 0 0 1 276 50 V72 A12 12 0 0 1 264 84 H214 L200 96 V84 A12 12 0 0 1 188 72 V50 A12 12 0 0 1 200 38 Z" {W}/>' +
  f'<text x="232" y="68" text-anchor="middle" font-family="Inter, sans-serif" font-size="18" font-weight="700" fill="{a}">¡Hola!</text>')
@scene('Algebra')
def _(G,a,b): return (shadow(160,40) +
  ln('M160 60 V164') + f'<path d="M134 168 H186" fill="none" stroke="{INK}" stroke-width="1.8" stroke-linecap="round"/>' + f'<circle cx="160" cy="58" r="5" {W}/>' + ln('M88 66 H232') +
  ln('M98 66 L80 116 M98 66 L116 116 M222 66 L204 116 M222 66 L240 116') +
  f'<rect x="86" y="84" width="26" height="28" rx="4" fill="{G}" stroke="{INK}" stroke-width="1.8"/><text x="99" y="104" text-anchor="middle" font-family="Inter, sans-serif" font-size="17" font-weight="700" fill="{INK}">x</text>' +
  f'<circle cx="214" cy="104" r="8" fill="{b}" stroke="{INK}" stroke-width="1.8"/><circle cx="231" cy="104" r="8" fill="{a}" stroke="{INK}" stroke-width="1.8"/><circle cx="222" cy="90" r="8" {W}/>' +
  f'<path d="M78 116 Q98 128 118 116 Z" {W}/><path d="M202 116 Q222 128 242 116 Z" {W}/>')
@scene('Geometry')
def _(G,a,b): return (shadow(160,70) +
  f'<path d="M84 172 V58 L184 172 Z" fill="{G}" stroke="{INK}" stroke-width="1.8" stroke-linejoin="round"/><path d="M98 158 V96 L152 158 Z" {W}/>' +
  ln('M234 40 L212 162 M234 40 L256 160') + f'<circle cx="260" cy="164" r="7" fill="{b}"/>' + f'<circle cx="234" cy="40" r="6" {W}/>' + ln('M234 34 V24') +
  f'<path d="M204 166 A40 40 0 0 0 266 168" fill="none" stroke="{INK}" stroke-width="1.8" stroke-dasharray="4 5" stroke-linecap="round"/>')
@scene('Statistics')
def _(G,a,b): return (shadow(160,72) +
  f'<rect x="96" y="46" width="136" height="122" rx="10" fill="{b}" transform="translate(6 6)"/>' +
  f'<rect x="96" y="46" width="136" height="122" rx="10" {W}/>' +
  ''.join(f'<rect x="{x}" y="{156-h}" width="18" height="{h}" rx="3" fill="{f}" stroke="{INK}" stroke-width="1.8"/>' for x,h,f in ((112,30,'#FFFFFF'),(136,62,G),(160,86,a),(184,52,G),(208,24,'#FFFFFF'))) +
  ln('M106 156 H222') + ln('M108 120 C130 118 140 60 170 60 S206 116 224 120'))
@scene('Calculus')
def _(G,a,b): return (
  f'<path d="M140 166 V118 C152 96 168 62 190 62 V166 Z" fill="{G}"/>' +
  ln('M92 166 H244') + ln('M98 172 V36') + ln('M100 150 C136 150 150 62 190 62 S232 134 244 140') +
  f'<path d="M150 34 L232 92" fill="none" stroke="{INK}" stroke-width="1.8" stroke-dasharray="5 5" stroke-linecap="round"/>' +
  f'<circle cx="194" cy="66" r="7" fill="{b}"/><circle cx="190" cy="62" r="6" {W}/>')
@scene('History')
def _(G,a,b): return (shadow(150,64) +
  f'<rect x="118" y="54" width="26" height="102" fill="{G}"/>' +
  f'<rect x="118" y="54" width="52" height="102" {L}/>' + ''.join(ln(f'M{x} 60 V150') for x in (131,144,157)) +
  f'<rect x="106" y="40" width="76" height="14" rx="3" {W}/><rect x="100" y="156" width="88" height="14" rx="3" {W}/>' +
  f'<rect x="206" y="94" width="40" height="60" fill="{b}" transform="translate(4 4)"/><rect x="206" y="94" width="40" height="60" {W}/>' +
  f'<rect x="200" y="86" width="52" height="10" rx="5" fill="{a}" stroke="{INK}" stroke-width="1.8"/><rect x="200" y="152" width="52" height="10" rx="5" fill="{a}" stroke="{INK}" stroke-width="1.8"/>' +
  ''.join(ln(f'M214 {y} H238') for y in (110,122,134)))
@scene('Civics and government')
def _(G,a,b): return (shadow(160,70) +
  f'<g transform="rotate(10 162 72)"><rect x="146" y="44" width="34" height="50" rx="3" {W}/><path d="M154 68 L161 75 L173 60" fill="none" stroke="{a}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></g>' +
  f'<rect x="100" y="96" width="120" height="76" rx="6" fill="{G}" stroke="{INK}" stroke-width="1.8"/>' +
  f'<rect x="136" y="92" width="48" height="8" rx="3" fill="{INK}"/>' +
  f'<circle cx="164" cy="138" r="16" fill="{b}"/><circle cx="160" cy="134" r="16" {W}/>' +
  f'<path d="M160 124 L163 131 L170 131 L164.5 135.5 L167 142 L160 138 L153 142 L155.5 135.5 L150 131 L157 131 Z" fill="{a}"/>')
@scene('Economics')
def _(G,a,b): return (shadow(176,72) +
  f'<rect x="84" y="44" width="110" height="88" rx="10" {W}/>' +
  f'<path d="M98 118 L124 96 L144 106 L178 66" fill="none" stroke="{a}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M166 64 L180 64 L180 78" fill="none" stroke="{a}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' +
  ''.join(f'<path d="M{x-24} {y} V{y-10} A24 7 0 0 1 {x+24} {y-10} V{y} A24 7 0 0 1 {x-24} {y} Z" fill="{G if i%2 else b}" stroke="{INK}" stroke-width="1.8"/>' for i,(x,y) in enumerate(((228,174),(228,164),(228,154),(228,144)))) +
  f'<ellipse cx="228" cy="134" rx="24" ry="7" {W}/>')
@scene('Psychology')
def _(G,a,b): return (shadow(150,58) +
  f'<path d="M120 172 V144 C96 136 90 106 96 84 C104 54 134 40 160 44 C190 50 206 72 204 98 L214 116 L204 120 V134 C204 142 198 146 190 146 H178 V172 Z" {W}/>' +
  f'<path d="M126 90 C124 72 138 62 152 64 C164 58 180 68 178 82 C186 90 180 104 168 104 C162 112 144 112 138 106 C128 106 122 98 126 90 Z" fill="{G}" stroke="{INK}" stroke-width="1.8"/>' +
  ln('M140 80 C146 74 152 86 158 78 S168 84 166 92') +
  f'<circle cx="236" cy="54" r="12" fill="{b}"/><circle cx="232" cy="50" r="12" {L}/><circle cx="214" cy="76" r="5" {L}/>')
@scene('Geography')
def _(G,a,b): return (shadow(160,40) +
  f'<circle cx="160" cy="94" r="50" {W}/>' +
  f'<path d="M126 70 C140 58 160 66 156 82 C152 96 132 96 124 88 Z M164 104 C178 96 198 102 196 118 C192 134 172 134 166 122 Z M132 116 C138 112 146 118 142 126 Z" fill="{G}" stroke="{INK}" stroke-width="1.8"/>' +
  f'<path d="M172 36 A60 60 0 0 1 172 152" {L}/>' + ln('M160 150 V168') +
  f'<ellipse cx="164" cy="172" rx="30" ry="7" fill="{b}"/><ellipse cx="160" cy="170" rx="30" ry="7" {L}/>')
@scene('Art')
def _(G,a,b): return (shadow(160,60) +
  ln('M126 176 L148 40 M194 176 L172 40 M160 176 V120') +
  f'<rect x="104" y="44" width="112" height="80" rx="3" {W}/>' +
  f'<circle cx="186" cy="70" r="12" fill="{b}"/><circle cx="182" cy="66" r="12" {L}/>' +
  f'<path d="M110 118 C130 92 146 100 158 110 C172 90 196 88 210 118 Z" fill="{G}" stroke="{INK}" stroke-width="1.8" stroke-linejoin="round"/>' +
  f'<g transform="rotate(30 240 110)"><rect x="234" y="70" width="10" height="64" rx="5" {W}/><path d="M234 70 C234 56 244 56 244 70 Z" fill="{a}" stroke="{INK}" stroke-width="1.8"/></g>')
@scene('Music')
def _(G,a,b): return (
  ln('M110 116 C110 50 210 50 210 116') +
  f'<rect x="96" y="106" width="28" height="48" rx="12" fill="{G}" stroke="{INK}" stroke-width="1.8"/><rect x="196" y="106" width="28" height="48" rx="12" fill="{G}" stroke="{INK}" stroke-width="1.8"/>' +
  f'<rect x="106" y="112" width="12" height="36" rx="6" {W}/><rect x="202" y="112" width="12" height="36" rx="6" {W}/>' +
  ln('M246 34 V70 M270 28 V64 M246 34 L270 28') +
  f'<ellipse cx="240" cy="72" rx="8" ry="6" fill="{a}" stroke="{INK}" stroke-width="1.8"/><ellipse cx="264" cy="66" rx="8" ry="6" fill="{b}" stroke="{INK}" stroke-width="1.8"/>')
@scene('Theater')
def _(G,a,b):
    mask='M-34 -40 C-34 -52 34 -52 34 -40 V0 C34 30 0 46 0 46 C0 46 -34 30 -34 0 Z'
    return (shadow(162,56) +
    f'<g transform="translate(190 102) rotate(12)"><path d="{mask}" fill="{G}" stroke="{INK}" stroke-width="1.8"/><path d="M-20 -16 q8 6 14 0 M6 -16 q8 6 14 0 M-12 24 q12 -12 24 0" {L}/></g>' +
    f'<g transform="translate(136 94) rotate(-10)"><path d="{mask}" {W}/><path d="M-20 -14 q8 -6 14 0 M6 -14 q8 -6 14 0 M-14 12 q14 16 28 0 Z" fill="{b}" stroke="{INK}" stroke-width="1.8" stroke-linejoin="round"/></g>')
@scene('Engineering')
def _(G,a,b): return (
  gear(140,104,52,10,G) + f'<circle cx="140" cy="104" r="16" {W}/>' +
  gear(214,62,28,8,b) + f'<circle cx="214" cy="62" r="9" {W}/>')
@scene('Digital literacy')
def _(G,a,b): return (shadow(160,80,166) +
  f'<rect x="104" y="44" width="112" height="82" rx="6" {W}/><rect x="114" y="54" width="92" height="62" rx="3" {L}/>' +
  f'<path d="M84 130 H236 L226 146 H94 Z" fill="{G}" stroke="{INK}" stroke-width="1.8" stroke-linejoin="round"/>' +
  f'<path d="M164 62 L184 68 V84 C184 98 174 106 164 110 C154 106 144 98 144 84 V68 Z" fill="{b}" transform="translate(4 3)"/>' +
  f'<path d="M160 60 L180 66 V82 C180 96 170 104 160 108 C150 104 140 96 140 82 V66 Z" {W}/>' +
  f'<path d="M151 84 L158 91 L170 77" fill="none" stroke="{a}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>')
@scene('Computer science')
def _(G,a,b): return (shadow(160,72) +
  f'<rect x="92" y="40" width="136" height="116" rx="10" fill="{b}" transform="translate(7 7)"/>' +
  f'<rect x="92" y="40" width="136" height="116" rx="10" {W}/>' + ln('M92 60 H228') +
  ''.join(f'<circle cx="{x}" cy="50" r="3.5" fill="{f}" stroke="{INK}" stroke-width="1.4"/>' for x,f in ((104,a),(116,b),(128,'#FFFFFF'))) +
  ''.join(f'<rect x="{x}" y="{y}" width="{w}" height="8" rx="4" fill="{f}"/>' for x,y,w,f in ((108,74,46,a),(160,74,30,G),(120,90,64,G),(120,106,40,b),(166,106,30,a),(108,122,56,G),(108,138,24,b))) +
  f'<rect x="138" y="136" width="4" height="12" fill="{INK}"/>')

DEPTS=[('Science',[('Biology','#2F9E62','#B9E4A6'),('Chemistry','#0E9AA7','#A6E8DE'),('Physics','#3F5BD9','#AFC4FF'),('Earth and space','#5B3FC4','#F4AED9'),('Environmental science','#5E9E2E','#F2D16B')]),
 ('English and languages',[('Literature','#E2483D','#F8BE8E'),('Writing','#E06C2B','#FFD48E'),('World languages','#D6457A','#FFC4A8')]),
 ('Math',[('Algebra','#0B84C6','#92E1F0'),('Geometry','#2E6FD8','#F6C65E'),('Statistics','#4F5BD5','#93E2CB'),('Calculus','#1E7F8F','#BCE8A6')]),
 ('Social sciences',[('History','#A0602B','#F3D193'),('Civics and government','#2F4FA8','#F4938A'),('Economics','#C9921A','#F7E28E'),('Psychology','#9B3FA8','#F7B6CB'),('Geography','#208B73','#A2DBF2')]),
 ('Arts',[('Art','#E5632E','#F9D34E'),('Music','#6A4FD8','#F59EBB'),('Theater','#B2264A','#F7B66B')]),
 ('Engineering and technology',[('Engineering','#4A5A66','#F2A85C'),('Digital literacy','#2C7BE5','#92E5CB'),('Computer science','#2E4A3C','#8FBBA0')])]
COLORS={n:(a,b) for _,subs in DEPTS for n,a,b in subs}

def svg(name, a=None, b=None):
    a,b = COLORS[name] if a is None or b is None else (a,b)
    gid='g-'+name.lower().replace(' ','-')
    return (f'<svg viewBox="0 0 320 200" role="img" aria-label="{name} cover" style="display: block; width: 100%; height: auto">'
            f'<defs><linearGradient id="{gid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{a}"/><stop offset="1" stop-color="{b}"/></linearGradient></defs>'
            f'{S[name](f"url(#{gid})",a,b)}</svg>')

if __name__=='__main__':
    import os
    # Theme-aware: ink lines follow currentColor and white fills take the cvp class, so CSS sets both per mode.
    themed=lambda x: x.replace(f'stroke="{INK}"','stroke="currentColor"').replace(f'fill="{INK}"','fill="currentColor"').replace('fill="#FFFFFF"','class="cvp"')
    out={n: themed(svg(n).replace(f' role="img" aria-label="{n} cover"', ' aria-hidden="true"')) for n in COLORS}
    js=('// Generated by scripts/covers.py. One line-art cover per subject.\n'
        f'export const COVERS = {json.dumps(out, ensure_ascii=False)};\n'
        f'export const COVER_GROUPS = {json.dumps([[d,[n for n,*_ in subs]] for d,subs in DEPTS])};\n')
    open(os.path.join(os.path.dirname(__file__),'..','src','covers.js'),'w').write(js)
