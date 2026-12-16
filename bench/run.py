import subprocess, time, statistics, glob, os, math
os.chdir(os.path.dirname(os.path.abspath(__file__))+"/..")
def run(cmd, reps=7):
    times=[]; out=""
    for _ in range(reps):
        t=time.perf_counter()
        r=subprocess.run(cmd,capture_output=True,text=True,timeout=120)
        times.append(time.perf_counter()-t); out=r.stdout.strip()
        if r.returncode!=0: out+=f" [rc={r.returncode} {r.stderr[:200]}]"
    return statistics.median(times), out
# Startup (empty -e, median of 15) is most of Node's wall time on
# the small benches, so report wall and startup-subtracted
# ("compute") ratios side by side; neither alone is honest.
tok_start,_=run(["./tok-js.elf","-e",""],reps=15)
node_start,_=run(["node","-e",""],reps=15)
print(f"startup median: tok-js {tok_start*1000:.2f}ms  node {node_start*1000:.2f}ms")
print(f"{'bench':14} {'tok wall':>9} {'node wall':>10} {'wall':>6} {'compute':>8}  match")
wall_ratios=[]; compute_ratios=[]
for f in sorted(glob.glob("bench/*.js")):
    tt,to=run(["./tok-js.elf",f]); nt,no=run(["node",f])
    wall_ratios.append(tt/nt)
    compute_ratios.append(max(tt-tok_start,0.001)/max(nt-node_start,0.001))
    print(f"{os.path.basename(f):14} {tt*1000:8.1f}ms {nt*1000:9.1f}ms "
          f"{tt/nt:5.2f}x {compute_ratios[-1]:7.2f}x  {to==no} ({to})")
def geomean(xs): return math.exp(sum(math.log(x) for x in xs)/len(xs))
print(f"geomean tok/node: wall {geomean(wall_ratios):.2f}x  "
      f"startup-subtracted {geomean(compute_ratios):.2f}x")
