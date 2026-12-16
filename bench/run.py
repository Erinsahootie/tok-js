import subprocess, time, glob, statistics, os, resource
os.chdir(os.path.dirname(os.path.abspath(__file__))+"/..")
def run(cmd, reps=3):
    times=[]; out=""
    for _ in range(reps):
        u0=resource.getrusage(resource.RUSAGE_CHILDREN).ru_utime
        r=subprocess.run(cmd,capture_output=True,text=True,timeout=120)
        u1=resource.getrusage(resource.RUSAGE_CHILDREN).ru_utime
        times.append(u1-u0); out=r.stdout.strip()
        if r.returncode!=0: out+=f" [rc={r.returncode} {r.stderr[:200]}]"
    return statistics.median(times), out
print(f"{'bench':16} {'tok-js':>9} {'node':>9} {'ratio':>7}  match")
for f in sorted(glob.glob("bench/*.js")):
    tt,to=run(["./tok-js.elf",f]); nt,no=run(["node",f])
    print(f"{os.path.basename(f):16} {tt:8.3f}s {nt:8.3f}s {tt/max(nt,0.001):6.1f}x  {to==no} ({to})")
