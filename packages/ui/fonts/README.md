# Fuentes alojadas en el repo

Las apps cargan estas fuentes con `next/font/local`, así el build no depende de Google Fonts.

| Familia | Archivos | Ejes | Licencia |
| --- | --- | --- | --- |
| Onest | `onest-latin`, `onest-latin-ext` | peso 100–900 | SIL OFL 1.1 (`LICENSE-onest.txt`) |
| Unbounded | `unbounded-latin`, `unbounded-latin-ext` | peso 200–900 | SIL OFL 1.1 (`LICENSE-unbounded.txt`) |
| Sora | `sora-latin`, `sora-latin-ext` | peso 100–800 | SIL OFL 1.1 (`LICENSE-sora.txt`) |
| JetBrains Mono | `jetbrains-mono-latin` | peso 100–800 | SIL OFL 1.1 (`LICENSE-jetbrains-mono.txt`) |

## Origen

Los `.woff2` y las licencias vienen sin modificar de los paquetes npm de Fontsource, que reempaquetan los archivos de Google Fonts:

- `@fontsource-variable/onest` 5.3.1
- `@fontsource-variable/unbounded` 5.3.0
- `@fontsource-variable/sora` 5.3.0
- `@fontsource-variable/jetbrains-mono` 5.3.0

Para actualizar una familia, copia `files/<familia>-latin-wght-normal.woff2`, `files/<familia>-latin-ext-wght-normal.woff2` y `LICENSE` de la versión nueva del paquete, y anota la versión aquí.

La OFL permite incluir y redistribuir las fuentes con el software siempre que se conserven el aviso de copyright y la licencia, que por eso están en esta carpeta.
