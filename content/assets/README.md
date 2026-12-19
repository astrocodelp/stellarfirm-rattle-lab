# Demo assets

`rattle-demo.cast`, `rattle-demo.gif`, and `rattle-demo.mp4` are a real terminal recording made with asciinema on macOS arm64.

The recording shows:

1. `antt check docs/primer/src/Snippets.antt`, using the patched macOS cache.
2. `./run-binary.sh`, which runs the checked-in x86-64 Linux Rattle binary in Ubuntu and prints exit status 55.

To regenerate the GIF and MP4 from the cast:

```sh
agg --font-size 20 rattle-demo.cast rattle-demo.gif
ffmpeg -i rattle-demo.gif -movflags faststart -pix_fmt yuv420p \
  -vf 'scale=trunc(iw/2)*2:trunc(ih/2)*2' rattle-demo.mp4
```
