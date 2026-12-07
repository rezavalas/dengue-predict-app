"""Busca en el volcado de uiautomator el botón «Agregar» del diálogo del ícono y escribe sus coordenadas."""
import re
import sys

x = open(sys.argv[1], encoding="utf-8").read()
for m in re.finditer(r'text="([^"]*)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', x):
    if m.group(1).strip().lower() in ("add", "add automatically", "agregar", "añadir", "add to home screen"):
        a, b, c, d = map(int, m.groups()[1:])
        print((a + c) // 2, (b + d) // 2)
        break
print("textos en pantalla:", sorted(set(t for t in re.findall(r'text="([^"]+)"', x)))[:30], file=sys.stderr)
