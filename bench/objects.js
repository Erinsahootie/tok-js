function Point(x,y){this.x=x;this.y=y;}
let pts=[]; for(let i=0;i<1000;i++) pts.push(new Point(i,i*2));
let s=0; for(let r=0;r<2000;r++){ for(let i=0;i<1000;i++){ s+=pts[i].x+pts[i].y; } }
console.log(s);
