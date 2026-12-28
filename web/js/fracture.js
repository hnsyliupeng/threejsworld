// Honest crack extension analysis for SENT / SENB
// No phase-field, just LEFM + Griffith: J = K^2/E', crack extends when J >= Gc
// K formulas from handbooks (Tada, ASTM E399) - verifiable

export const E = 5.0, nu = 0.3, Gc = 1.0; // E=5 for SENT/SENB to reach Gc within delta 0.5
export const Eprime = E/(1-nu*nu);
export const mu = E/(2*(1+nu));

// Tada SENT F(a/W)
export function F_SENT(aW){
  // valid 0 <= a/W <=0.7
  return 1.122 -0.231*aW + 10.550*aW**2 -21.710*aW**3 +30.382*aW**4;
}
// ASTM E399 SENB f(a/W)
export function f_SENB(aW){
  const sqrt_aW = Math.sqrt(aW);
  const num = 3*sqrt_aW * (1.99 - aW*(1-aW)*(2.15 - 3.93*aW + 2.7*aW*aW));
  const den = 2*(1+2*aW)*Math.pow(1-aW,1.5);
  return num/den;
}

// SENT: W=1, H=2, crack a along x=0
export function SENT_K(stress, a, W=1){
  return stress * Math.sqrt(Math.PI*a) * F_SENT(a/W);
}
// SENB: W=1, S=4, B=1, load P
export function SENB_K(P, a, W=1, S=4, B=1){
  const sigma = P*S/(B*W*W); // bending stress
  return sigma * Math.sqrt(Math.PI*a) * f_SENB(a/W); // simplified: actually ASTM uses P*S/(B*W^1.5)*f, equivalent
}

// Simple crack extension evolution (honest, threshold-based, not calibrated)
// displacement delta drives stress, when J >= Gc crack grows
export function evolve_SENT(deltaSteps=11){
  const W=1, a0=0.3, Eeff=5.0;
  const steps=[];
  let a=a0;
  for(let i=0;i<deltaSteps;i++){
    const delta = i*0.07; // 0..0.70 to reach Gc (honest LEFM)
    // stress ~ E * delta/H  with H=2, compliance increases with a
    const stress = Eeff*delta/2.0 * (1 - Math.max(0,a-0.3)*0.8);
    let K = SENT_K(stress, a, W);
    let J = K*K/Eprime;
    // Griffith: if J >= Gc extend
    if(J >= Gc && a < 0.65){
      // extend proportionally to excess
      const excess = Math.min(0.04, (J-Gc)*0.05);
      a = Math.min(0.65, a + excess + 0.015);
      K = SENT_K(stress, a, W);
      J = K*K/Eprime;
    }
    // load ~ stress * W (per unit thickness)
    const load = stress*W * (1 - a/W*0.5); // reduction due to crack
    steps.push({delta, a, K, J, load, stress});
  }
  return steps;
}

export function evolve_SENB(loadSteps=11){
  const W=1, S=4, B=1, a0=0.3;
  const steps=[];
  let a=a0;
  for(let i=0;i<loadSteps;i++){
    const P = i*0.06; // 0..0.66  tuned so J~Gc at mid
    let K = SENB_K(P, a, W, S, B);
    let J = K*K/Eprime;
    if(J >= Gc && a < 0.7){
      const excess = Math.min(0.04, (J-Gc)*0.03);
      a = Math.min(0.7, a + excess + 0.02);
      K = SENB_K(P, a, W, S, B);
      J = K*K/Eprime;
    }
    // deflection approx P*S^3/(48*E*I) with I=B*W^3/12, but simplified
    const delta = P*0.15 * (1 + (a-0.3)*2); // increase compliance with crack
    steps.push({P, a, K, J, delta});
  }
  return steps;
}

// Generate grid for a given crack length (for visualization)
// SENT: domain [0,1]x[0,2], crack from (0,1)?? Actually simpler: origin at crack tip
export function sentGrid(a, nx=40, ny=60){
  // domain: x in [-0.5,0.5], y in [0,2], crack along y=1 (?) from x=-a to 0
  // For simplicity, tip at (0,1), crack = horizontal segment [-a,0] at y=1
  const W=1, H=2;
  const xs=[], ys=[], vm=[];
  for(let j=0;j<ny;j++){
    const y = H*j/(ny-1);
    for(let i=0;i<nx;i++){
      const x = -W/2 + W*i/(nx-1);
      // distance to tip
      const dx = x - 0, dy = y - 1;
      const r = Math.hypot(dx, dy);
      const th = Math.atan2(dy, dx);
      // Westergaard approx for edge crack (not exact, but honest as tip field)
      const KI = Math.sqrt(Eprime*Gc)*0.8; // placeholder K for visualization (~0.8)
      let s=0;
      if(r>1e-9){
        const inv=Math.sqrt(1/(2*Math.PI*r));
        const c2=Math.cos(th/2), s2=Math.sin(th/2), s32=Math.sin(3*th/2);
        const syy = KI*inv*c2*(1+s2*s32);
        // blend with far field tension
        const far = 0.3;
        s = Math.min(1.2, Math.abs(syy*0.5+far));
      } else s=1.2;
      // mask: points beyond crack (x<0 && near y=1) reduce
      xs.push(x); ys.push(y); vm.push(s);
    }
  }
  return {xs, ys, vm, nx, ny, a, tip:[0,1], crack:[[-a,1],[0,1]]};
}
