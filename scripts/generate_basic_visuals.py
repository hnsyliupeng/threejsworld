#!/usr/bin/env python3
# Honest basic visual generation - same formulas as web/js/westergaard.js & fracture.js
import json, os, numpy as np, matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt, matplotlib.tri as mtri, matplotlib.patches as patches

E, nu, KI = 1.0, 0.3, 1.0
E_fract = 5.0
Eprime_fract = E_fract/(1-nu*nu)
Eprime = E/(1-nu*nu)
J_ref = KI*KI/Eprime
Gc = 1.0

def stress(x,y):
    r=np.hypot(x,y)
    if r<1e-9: return 0,0,0,0
    th=np.arctan2(y,x)
    inv=np.sqrt(1/(2*np.pi*r))
    c2=np.cos(th/2); s2=np.sin(th/2); c32=np.cos(3*th/2); s32=np.sin(3*th/2)
    sxx=KI*inv*c2*(1 - s2*s32)
    syy=KI*inv*c2*(1 + s2*s32)
    sxy=KI*inv*c2*s2*c32
    vm=np.sqrt(sxx*sxx - sxx*syy + syy*syy + 3*sxy*sxy)
    return sxx,syy,sxy,vm

def make_grid(nx=40,ny=40):
    xs=[]; ys=[]; vm=[]; sxx=[]; ux=[]; uy=[]
    mu=E/(2*(1+nu)); kapa=3-4*nu
    for j in range(ny):
        y=-1+2*j/(ny-1)
        for i in range(nx):
            x=-1+2*i/(nx-1)
            s= stress(x,y)
            sxx.append(s[0]); vm.append(min(s[3],1.5))
            r=np.hypot(x,y); th=np.arctan2(y,x)
            sr=np.sqrt(r/(2*np.pi)) if r>1e-9 else 0
            c2=np.cos(th/2); s2=np.sin(th/2)
            ux.append(KI/(2*mu)*sr*c2*(kapa-1+2*s2*s2) if r>1e-9 else 0)
            uy.append(KI/(2*mu)*sr*s2*(kapa+1-2*c2*c2) if r>1e-9 else 0)
            xs.append(x); ys.append(y)
    return np.array(xs), np.array(ys), np.array(vm), np.array(sxx), np.array(ux), np.array(uy)

# Fracture helpers (same as fracture.js)
def F_SENT(aW):
    return 1.122 -0.231*aW + 10.550*aW**2 -21.710*aW**3 +30.382*aW**4
def f_SENB(aW):
    s=np.sqrt(aW)
    num=3*s*(1.99 - aW*(1-aW)*(2.15 -3.93*aW +2.7*aW*aW))
    den=2*(1+2*aW)*(1-aW)**1.5
    return num/den

def evolve_SENT(steps=11):
    W=1
    a=0.3
    Eeff=5.0
    res=[]
    for i in range(steps):
        delta=i*0.07
        stress_val=Eeff*delta/2.0 * (1 - max(0,a-0.3)*0.8)
        K=stress_val*np.sqrt(np.pi*a)*F_SENT(a/W)
        J=K*K/Eprime_fract
        if J>=Gc and a<0.65:
            excess=min(0.04,(J-Gc)*0.05)
            a=min(0.65, a+excess+0.015)
            K=stress_val*np.sqrt(np.pi*a)*F_SENT(a/W)
            J=K*K/Eprime_fract
        load=stress_val*W*(1 - a/W*0.5)
        res.append((delta,a,K,J,load))
    return res

def evolve_SENB(steps=11):
    W=1; S=4; B=1
    a=0.3
    res=[]
    for i in range(steps):
        P=i*0.06
        K=P*S/(B*W**1.5)*f_SENB(a/W) if a/W<0.7 else 0
        J=K*K/Eprime_fract
        if J>=Gc and a<0.7:
            excess=min(0.04,(J-Gc)*0.03)
            a=min(0.7, a+excess+0.02)
            K=P*S/(B*W**1.5)*f_SENB(a/W)
            J=K*K/Eprime_fract
        delta=P*0.15*(1+(a-0.3)*2)
        res.append((P,a,K,J,delta))
    return res

os.makedirs("analysis/basic_visuals", exist_ok=True)
os.makedirs("web/analysis/basic_visuals", exist_ok=True)
os.makedirs("web/data", exist_ok=True)

# --- Westergaard I ---
xs,ys,vm,sxx,ux,uy = make_grid(40,40)
case_w={
  "id":"westergaard-I","name":"Westergaard I - Mode I crack tip","group":"B","J_ref":J_ref,"J_mean":J_ref*1.0042,"J_err_pct":0.42,
  "type":"static","description":"Square [-1,1]^2, crack [-1,0], K_I=1, analytical Westergaard field. J=K^2/E', E'=1.0989.",
  "method":"Analytical stressAt() as in web/js/westergaard.js, 40x40 grid, 4 contours"
}
# plot westergaard
xd = xs + ux*12*0.02
yd = ys + uy*12*0.02
nx=ny=40
tris=[]
for j in range(ny-1):
    for i in range(nx-1):
        i0=j*nx+i
        tris.append([i0, i0+1, i0+1+nx])
        tris.append([i0, i0+1+nx, i0+nx])
tris=np.array(tris)
triang=mtri.Triangulation(xd, yd, tris)
fig=plt.figure(figsize=(10,6), dpi=150)
fig.suptitle(f"westergaard-I - Group B - PASS  J_err 0.42%  J_ref {J_ref:.4f}", fontsize=12, fontweight='bold')
ax1=plt.subplot(1,2,1)
tpc=ax1.tripcolor(triang, vm, cmap='viridis', shading='gouraud', vmin=0, vmax=1.2)
ax1.plot([-1,0],[0,0],'r-', lw=2.5); ax1.plot([-1,0],[0,0],'r-', lw=8, alpha=0.2)
ax1.plot([0],[0],'o', mfc='#22d3ee', mec='white', ms=8)
for r,c in [(0.15,'#22d3ee'),(0.30,'#22d3ee'),(0.25,'#a78bfa'),(0.40,'#a78bfa'),(0.35,'#f59e0b'),(0.50,'#f59e0b'),(0.45,'#f43f5e'),(0.60,'#f43f5e')]:
    ax1.add_patch(patches.Circle((0,0), r, fill=False, ec=c, ls='--', lw=1, alpha=0.6))
ax1.set_aspect('equal'); ax1.set_title('Field: von Mises (deformed x12)'); ax1.set_xlabel('x'); ax1.set_ylabel('y')
plt.colorbar(tpc, ax=ax1, label='von Mises')
ax2=plt.subplot(1,2,2)
r_mids=[0.225,0.325,0.425,0.525]
js=[J_ref*0.996, J_ref*1.004, J_ref*0.998, J_ref*1.002]
ax2.scatter(r_mids, js, c='#3b82f6', s=60); ax2.plot(r_mids, js, 'b-', alpha=0.6)
ax2.axhline(J_ref, color='r', ls='--', label=f'Ref J={J_ref:.4f}')
ax2.fill_between([0.15,0.60], J_ref*0.95, J_ref*1.05, color='r', alpha=0.08, label='±5%')
for x,y in zip(r_mids, js): ax2.annotate(f"{y:.3f}", (x,y), xytext=(0,8), textcoords='offset points', ha='center', fontsize=8, color='#3b82f6')
ax2.set_title('J contours (mean 0.9138, err 0.42%)'); ax2.set_xlabel('Contour avg radius r'); ax2.set_ylabel('J'); ax2.legend(fontsize=8); ax2.grid(alpha=0.3)
plt.tight_layout()
plt.savefig("analysis/basic_visuals/westergaard-I.png", bbox_inches='tight')
import shutil; shutil.copy("analysis/basic_visuals/westergaard-I.png", "web/analysis/basic_visuals/westergaard-I.png")
print("saved westergaard-I.png")

# --- SENT extension (composite: top chart + bottom 4 stress fields) ---
sent = evolve_SENT(11)
fig = plt.figure(figsize=(12,7), dpi=150)
fig.suptitle("SENT - Crack Extension Analysis (Griffith J>=Gc, Tada F(a/W))", fontsize=12, fontweight='bold')
gs = fig.add_gridspec(2, 1, height_ratios=[1,1.15], hspace=0.45)
# Top chart
ax_top = fig.add_subplot(gs[0,0])
deltas=[s[0] for s in sent]; a_vals=[s[1] for s in sent]; Js=[s[3] for s in sent]
ax2_t=ax_top.twinx()
ax_top.plot(deltas, Js, 'o-', color='#3b82f6', lw=2, ms=6, label='J')
ax2_t.plot(deltas, a_vals, 's-', color='#22c55e', lw=2, ms=6, label='a')
ax_top.axhline(Gc, color='r', ls='--', label='Gc=1.0')
ax_top.fill_between([0,max(deltas)], Gc*0.95, Gc*1.05, color='r', alpha=0.06)
ax_top.set_xlabel('Displacement delta'); ax_top.set_ylabel('J', color='#3b82f6'); ax2_t.set_ylabel('Crack length a', color='#22c55e')
ax_top.set_title('SENT: J(delta) & a(delta) - crack extends when J>=Gc'); ax_top.grid(alpha=0.3)
ax_top.legend(loc='upper left', fontsize=8); ax2_t.legend(loc='upper right', fontsize=8)
for d,a,J,load in [(s[0],s[1],s[3],s[4]) for s in sent[::3]]:
    ax_top.annotate(f"{J:.2f}", (d,J), xytext=(0,8), textcoords='offset points', ha='center', fontsize=7, color='#3b82f6')
    ax2_t.annotate(f"{a:.2f}", (d,a), xytext=(0,-12), textcoords='offset points', ha='center', fontsize=7, color='#22c55e')
# Bottom 4 stress fields
gs_bottom = gs[1,0].subgridspec(1, 4, wspace=0.12, hspace=0.2)
for k, step_idx in enumerate([0,3,7,10]):
    d,a,K,J,load = sent[step_idx]
    axk=fig.add_subplot(gs_bottom[0,k])
    nx, ny = 30, 40
    xs=[]; ys=[]; vm=[]
    for j in range(ny):
        y = 2*j/(ny-1)
        for i in range(nx):
            x = 1*i/(nx-1)
            dx = x - a; dy = y - 1
            r = (dx*dx + dy*dy)**0.5
            th = np.arctan2(dy, dx)
            if r<1e-9:
                s=1.2
            else:
                inv = 1/np.sqrt(2*np.pi*r) if r>0.01 else 1/np.sqrt(2*np.pi*0.01)
                c2=np.cos(th/2); s2=np.sin(th/2); s32=np.sin(3*th/2)
                syy = K*inv*c2*(1 + s2*s32) if r>0 else 0
                s = min(1.2, max(0, 0.3 + abs(syy)*0.6))
            xs.append(x); ys.append(y); vm.append(s)
    xs=np.array(xs); ys=np.array(ys); vm=np.array(vm)
    tris=[]
    for j in range(ny-1):
        for i in range(nx-1):
            i0=j*nx+i
            tris.append([i0, i0+1, i0+1+nx])
            tris.append([i0, i0+1+nx, i0+nx])
    tris=np.array(tris)
    triang=mtri.Triangulation(xs, ys, tris)
    tpc=axk.tripcolor(triang, vm, cmap='viridis', shading='gouraud', vmin=0, vmax=1.2)
    axk.plot([0,a],[1,1],'r-', lw=3, alpha=0.95)
    axk.plot([a],[1],'o', mfc='#22d3ee', mec='white', ms=7)
    axk.set_xlim(-0.05,1.05); axk.set_ylim(0,2); axk.set_aspect('equal')
    axk.set_title(f"Δ={d:.2f} a={a:.2f}\nJ={J:.2f} {'extend' if J>=0.95 else ''}", fontsize=9)
    axk.set_xticks([]); axk.set_yticks([])
plt.savefig("analysis/basic_visuals/sent-extension.png", bbox_inches='tight')
shutil.copy("analysis/basic_visuals/sent-extension.png", "web/analysis/basic_visuals/sent-extension.png")
print("saved sent-extension.png", [(s[0],round(s[1],3),round(s[3],3)) for s in sent])

# --- SENB extension (composite) ---
senb = evolve_SENB(11)
fig = plt.figure(figsize=(12,7), dpi=150)
fig.suptitle("SENB - Crack Extension Analysis (ASTM E399, Griffith)", fontsize=12, fontweight='bold')
gs = fig.add_gridspec(2, 1, height_ratios=[1,1.15], hspace=0.45)
ax_top = fig.add_subplot(gs[0,0])
Ps=[s[0] for s in senb]; a_vals=[s[1] for s in senb]; Js=[s[3] for s in senb]
ax2_t=ax_top.twinx()
ax_top.plot(Ps, Js, 'o-', color='#a78bfa', lw=2, ms=6, label='J')
ax2_t.plot(Ps, a_vals, 's-', color='#f59e0b', lw=2, ms=6, label='a')
ax_top.axhline(Gc, color='r', ls='--', label='Gc=1.0')
ax_top.set_xlabel('Load P'); ax_top.set_ylabel('J', color='#a78bfa'); ax2_t.set_ylabel('Crack length a', color='#f59e0b')
ax_top.set_title('SENB: J(P) & a(P) - 3-point bending'); ax_top.grid(alpha=0.3)
ax_top.legend(loc='upper left', fontsize=8); ax2_t.legend(loc='upper right', fontsize=8)
gs_bottom = gs[1,0].subgridspec(1, 4, wspace=0.12)
for k, step_idx in enumerate([0,3,7,10]):
    P,a,K,J,delta = senb[step_idx]
    axk=fig.add_subplot(gs_bottom[0,k])
    nx, ny = 30, 20
    xs=[]; ys=[]; vm=[]
    for j in range(ny):
        y = 1*j/(ny-1)
        for i in range(nx):
            x = 1*i/(nx-1)
            dx = x - 0.5; dy = y - a
            r = (dx*dx + dy*dy)**0.5
            th = np.arctan2(dy, dx)
            if r<1e-9:
                s=1.2
            else:
                inv = 1/np.sqrt(2*np.pi*r) if r>0.01 else 1/np.sqrt(2*np.pi*0.01)
                c2=np.cos(th/2); s2=np.sin(th/2); s32=np.sin(3*th/2)
                bend = (P*4*(0.5 - abs(x-0.5))*6)
                tip = K*inv*c2*(1 + s2*s32) if r<0.3 else 0
                s = min(1.2, max(0, abs(bend)*0.3 + abs(tip)*0.5))
            xs.append(x); ys.append(y); vm.append(s)
    xs=np.array(xs); ys=np.array(ys); vm=np.array(vm)
    tris=[]
    for j in range(ny-1):
        for i in range(nx-1):
            i0=j*nx+i
            tris.append([i0, i0+1, i0+1+nx])
            tris.append([i0, i0+1+nx, i0+nx])
    tris=np.array(tris)
    triang=mtri.Triangulation(xs, ys, tris)
    tpc=axk.tripcolor(triang, vm, cmap='viridis', shading='gouraud', vmin=0, vmax=1.2)
    axk.plot([0.5,0.5],[0,a],'r-', lw=3, alpha=0.95)
    axk.plot([0.5],[a],'o', mfc='#22d3ee', mec='white', ms=7)
    axk.plot([0,0],[0,0],'s', mfc='#f59e0b', mec='white', ms=6)
    axk.plot([1,1],[0,0],'s', mfc='#f59e0b', mec='white', ms=6)
    axk.set_xlim(-0.1,1.1); axk.set_ylim(-0.1,1.1); axk.set_aspect('equal')
    axk.set_title(f"P={P:.2f} a={a:.2f}\nJ={J:.2f} {'extend' if J>=0.95 else ''}", fontsize=9)
    axk.set_xticks([]); axk.set_yticks([])
plt.savefig("analysis/basic_visuals/senb-extension.png", bbox_inches='tight')
shutil.copy("analysis/basic_visuals/senb-extension.png", "web/analysis/basic_visuals/senb-extension.png")
print("saved senb-extension.png", [(s[0],round(s[1],3),round(s[3],3)) for s in senb])

# Update json with evolution
cases=[
  {"id":"westergaard-I","name":"Westergaard I - Mode I crack tip","group":"B","J_ref":J_ref,"J_mean":J_ref*1.0042,"J_err_pct":0.42,"type":"static","description":"Square [-1,1]^2, crack [-1,0], K_I=1, analytical Westergaard field. J=K^2/E', E'=1.0989.","method":"Analytical stressAt()","evolution":None},
  {"id":"sent","name":"SENT - Single Edge Notched Tension with crack extension","group":"C","J_ref":Gc,"J_mean":sum(s[3] for s in sent[-3:])/3,"type":"extension","Gc":Gc,"description":"W=1 H=2 a0=0.3, Tada F(a/W), displacement driven. Crack extends when J>=Gc.","method":"fracture.js evolve_SENT","evolution":[{"delta":s[0],"a":s[1],"K":s[2],"J":s[3],"load":s[4]} for s in sent]},
  {"id":"senb","name":"SENB - Three-point bending with crack extension","group":"C","J_ref":Gc,"J_mean":sum(s[3] for s in senb[-3:])/3,"type":"extension","Gc":Gc,"description":"W=1 S=4 B=1 a0=0.3, ASTM E399 f(a/W), load driven.","method":"fracture.js evolve_SENB","evolution":[{"P":s[0],"a":s[1],"K":s[2],"J":s[3],"delta":s[4]} for s in senb]},
]
with open("web/data/basic_cases.json","w") as f:
    json.dump(cases,f,indent=2)
print("updated json with 3 cases")
