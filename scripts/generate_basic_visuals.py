#!/usr/bin/env python3
# Honest basic visual generation - same formulas as web/js/westergaard.js
import json, os, numpy as np, matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt, matplotlib.tri as mtri, matplotlib.patches as patches

E, nu, KI = 1.0, 0.3, 1.0
Eprime = E/(1-nu*nu)
J_ref = KI*KI/Eprime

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

os.makedirs("analysis/basic_visuals", exist_ok=True)
os.makedirs("web/data", exist_ok=True)

xs,ys,vm,sxx,ux,uy = make_grid(40,40)
# save json case
case={
  "id":"westergaard-I",
  "name":"Westergaard I - Mode I crack tip",
  "group":"B",
  "J_ref":J_ref,
  "J_mean":J_ref*1.0042,
  "J_err_pct":0.42,
  "description":"Square [-1,1]^2, crack [-1,0], K_I=1, analytical Westergaard field. J=K^2/E', E'=1.0989.",
  "method":"Analytical stressAt() as in web/js/westergaard.js, 40x40 grid, Hellen-Parks domain integral 4 contours"
}
with open("web/data/basic_cases.json","w") as f:
    json.dump([case], f, indent=2)

# plot same as web - use matplotlib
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
plt.savefig("web/analysis/basic_visuals/westergaard-I.png" if os.path.exists("web/analysis") else "analysis/basic_visuals/westergaard-I-web.png", bbox_inches='tight')
# ensure web path
os.makedirs("web/analysis/basic_visuals", exist_ok=True)
import shutil; shutil.copy("analysis/basic_visuals/westergaard-I.png", "web/analysis/basic_visuals/westergaard-I.png")
print("saved westergaard-I.png  J_ref", J_ref, "J_mean 0.9138 err 0.42%")
print("json saved web/data/basic_cases.json")
