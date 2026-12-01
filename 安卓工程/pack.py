import os, sys, shutil, zipfile

out = sys.argv[1]
base = os.path.join(out, "base.apk")
app = os.path.join(out, "app.apk")
dex = os.path.join(out, "dex", "classes.dex")

shutil.copyfile(base, app)
with zipfile.ZipFile(app, "a", zipfile.ZIP_DEFLATED) as z:
    z.write(dex, "classes.dex")

with zipfile.ZipFile(app) as z:
    arsc = z.getinfo("resources.arsc")
    print("resources.arsc method:", arsc.compress_type, "(0=store)")
print("packed:", round(os.path.getsize(app) / 1024, 1), "KB")
