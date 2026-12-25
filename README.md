# Where Is the Origin? Compressed Write-Time KV Caches Break the Gauge Invariance of Relative Camera Encodings

Kang Yang, Tianci Bu, Yance Fang, Deying Li, Yongcai Wang

School of Information, Renmin University of China · The Hong Kong University of Science and Technology · Hebei Key Laboratory of Real-virtual Integrated Autonomous Systems

**[Project page](https://sidiangongyuan.github.io/where-is-the-origin/)** · [Explainer video, 5 min](https://sidiangongyuan.github.io/where-is-the-origin/#video)

[![Videos of one world model with the write-time and the read-time cache](assets/media/card.jpg)](https://sidiangongyuan.github.io/where-is-the-origin/)

Relative camera encodings let a video world model ignore where the world origin lies. Compressing its key-value cache
breaks this property. Most released code applies the camera pose before it caches keys and values, so the cache holds
world coordinates, and their rounding error grows with the distance from the origin.

The **read-time transform** caches keys and values in their own camera's coordinates and applies the pose when attention
reads them. It needs no training and keeps the cache size. It removes or delays the failure on five models and under six
kinds of compression.

On 50 clips of the MIND benchmark, with a 2-bit camera cache and the origin moved by 25 m, 0.9% of the tested frames of
HY-WorldPlay pass our quality check with the write-time order and 58.1% with the read-time order. Without compression,
58.5% pass.

## This repository

It holds the project page, a static site without a build step. To view it offline, clone the repository and open
`index.html` in a browser that plays H.264 video.

## Citation

```bibtex
@misc{yang2026origin,
  title  = {Where Is the Origin? Compressed Write-Time KV Caches Break the Gauge Invariance of Relative Camera Encodings},
  author = {Kang Yang and Tianci Bu and Yance Fang and Deying Li and Yongcai Wang},
  year   = {2026}
}
```

## Credits

The comparison videos are AI-generated: unretouched model output, scaled and cropped for the web. The input scenes come from
[MIND](https://huggingface.co/datasets/CSU-JPG/MIND) (MIT),
[KITTI](https://www.cvlibs.net/datasets/kitti/) ([CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/)),
[CARLA](https://github.com/carla-simulator/carla#license) (CC BY) and
[Unvanquished](https://unvanquished.net/), map Vega by Stijn Buys ([CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)).
Images derived from them keep these licences. The fonts are Geist and Geist Mono (OFL 1.1) and the icons Tabler Icons
(MIT); their licences are in `assets/`.
