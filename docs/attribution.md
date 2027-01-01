# Third-party licences and attribution

The [release audit](audit-report.md#licensing-and-security-findings) traced 85 installed Python distributions on Intel macOS. This inventory connects each release to its licence and source. For model provenance, see [models and data](#models-and-data). For container builds, see [binary redistribution](#binary-redistribution).

## Direct dependencies

The first table lists the 11 packages in [requirements-demo.txt](../requirements-demo.txt) and three optional embedding packages in [requirements.txt](../requirements.txt). Package names link to the source code and versions link to release records. The [OCR constraints](../constraints-ocr.txt) select the tested OpenCV and ONNX Runtime builds on Intel macOS.

These versions come from the Python 3.11.7 environment audited on 31 December 2026. See [the clean installation](#fresh-demo-installation) for the versions resolved on 1 January 2027.

| Upstream source | Installed release | Project license |
| --- | --- | --- |
| [haystack-ai](https://github.com/deepset-ai/haystack) | [2.14.0](https://pypi.org/project/haystack-ai/2.14.0/) | Apache-2.0 |
| [sentence-transformers](https://github.com/huggingface/sentence-transformers) | [3.4.1](https://pypi.org/project/sentence-transformers/3.4.1/) | Apache-2.0 |
| [transformers](https://github.com/huggingface/transformers) | [4.48.3](https://pypi.org/project/transformers/4.48.3/) | Apache-2.0 |
| [torch](https://github.com/pytorch/pytorch) | [2.2.2](https://pypi.org/project/torch/2.2.2/) | BSD-3-Clause |
| [numpy](https://github.com/numpy/numpy) | [1.26.4](https://pypi.org/project/numpy/1.26.4/) | BSD-3-Clause |
| [rapidocr-onnxruntime](https://github.com/RapidAI/RapidOCR) | [1.4.4](https://pypi.org/project/rapidocr-onnxruntime/1.4.4/) | Apache-2.0 |
| [fastapi](https://github.com/fastapi/fastapi) | [0.168.0](https://pypi.org/project/fastapi/0.168.0/) | MIT |
| [starlette](https://github.com/Kludex/starlette) | [1.10.0](https://pypi.org/project/starlette/1.10.0/) | BSD-3-Clause |
| [python-multipart](https://github.com/Kludex/python-multipart) | [0.0.34](https://pypi.org/project/python-multipart/0.0.34/) | Apache-2.0 |
| [uvicorn](https://github.com/Kludex/uvicorn) | [0.56.0](https://pypi.org/project/uvicorn/0.56.0/) | BSD-3-Clause |
| [pydantic](https://github.com/pydantic/pydantic) | [2.14.4](https://pypi.org/project/pydantic/2.14.4/) | MIT |
| [pytest](https://github.com/pytest-dev/pytest) | [9.2.0](https://pypi.org/project/pytest/9.2.0/) | MIT |
| [httpx2](https://github.com/pydantic/httpx2) | [2.18.1](https://pypi.org/project/httpx2/2.18.1/) | BSD-3-Clause |
| [pillow](https://github.com/python-pillow/Pillow) | [13.0.0](https://pypi.org/project/pillow/13.0.0/) | MIT-CMU |

## Models and data

- **Document checks.** RapidOCR loads PaddleOCR’s PP-OCRv4 mobile detector and recognizer and the mobile v2.0 orientation classifier from its wheel. All three ONNX files matched the SHA-256 values in the [RapidOCR registry](https://github.com/RapidAI/RapidOCR/blob/main/python/rapidocr/default_models.yaml#L300-L358). The [model license and attribution notice](https://github.com/RapidAI/RapidOCR/blob/main/python/MODEL_LICENSES.md) identifies PaddleOCR as the upstream source and specifies Apache-2.0. No OpenRAIL-M weights were found.
- **Policy retrieval.** The optional [sentence-transformers/all-MiniLM-L6-v2 snapshot](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/tree/1110a243fdf4706b3f48f1d95db1a4f5529b4d41) in the local cache is revision `1110a243fdf4706b3f48f1d95db1a4f5529b4d41`, Apache-2.0. Without a cached model the default search uses local keywords.
- **Data.** The team wrote the [seven policy summaries](../data/policy_corpus.json) and generated the [synthetic examples](../data/README.md). The corpus lists official publications, URLs and review dates. Publishers retain rights to their material, including the [public OCR examples](../examples/README.md) downloaded separately.

## Key transitive dependencies

| Upstream source | Installed release | Project license |
| --- | --- | --- |
| [onnxruntime](https://github.com/microsoft/onnxruntime) | [1.16.3](https://pypi.org/project/onnxruntime/1.16.3/) | MIT |
| [opencv-python](https://github.com/opencv/opencv-python) | [4.9.0.80](https://pypi.org/project/opencv-python/4.9.0.80/) | MIT wrapper, Apache-2.0 OpenCV |
| [shapely](https://github.com/shapely/shapely) | [2.2.0](https://pypi.org/project/shapely/2.2.0/) | BSD-3-Clause |
| [pyclipper](https://github.com/fonttools/pyclipper) | [1.4.0](https://pypi.org/project/pyclipper/1.4.0/) | MIT |
| [pyyaml](https://github.com/yaml/pyyaml) | [6.0.4](https://pypi.org/project/pyyaml/6.0.4/) | MIT |
| [six](https://github.com/benjaminp/six) | [1.17.0](https://pypi.org/project/six/1.17.0/) | MIT |
| [tqdm](https://github.com/tqdm/tqdm) | [4.70.1](https://pypi.org/project/tqdm/4.70.1/) | MPL-2.0 AND MIT |
| [scipy](https://github.com/scipy/scipy) | [1.17.1](https://pypi.org/project/scipy/1.17.1/) | BSD-3-Clause |
| [scikit-learn](https://github.com/scikit-learn/scikit-learn) | [1.9.1](https://pypi.org/project/scikit-learn/1.9.1/) | BSD-3-Clause |
| [tokenizers](https://github.com/huggingface/tokenizers) | [0.21.4](https://pypi.org/project/tokenizers/0.21.4/) | Apache-2.0 |
| [safetensors](https://github.com/huggingface/safetensors) | [0.8.0](https://pypi.org/project/safetensors/0.8.0/) | Apache-2.0 |
| [huggingface-hub](https://github.com/huggingface/huggingface_hub) | [0.36.2](https://pypi.org/project/huggingface-hub/0.36.2/) | Apache-2.0 |
| [pydantic-core](https://github.com/pydantic/pydantic/tree/main/pydantic-core) | [2.50.5](https://pypi.org/project/pydantic-core/2.50.5/) | MIT |

## Binary redistribution

Humanova distributes source code separately from package wheels, model weights and the virtual environment. The findings below cover the installed Intel Mac wheels. Before distributing binaries or containers, check the target build and retain the applicable notices, licence texts and source offers.

- **OpenCV.** Its `cv2/LICENSE-3RD-PARTY.txt` includes LGPL terms for FFmpeg. The installed `libavcodec.60.31.102.dylib` reports **GPL-3.0-or-later** with `--enable-gpl` and `--enable-version3`. See [FFmpeg licensing](https://www.ffmpeg.org/legal.html). OpenCV also reports Intel IPP 2021.9.1. The wheel’s Intel Simplified Software License restricts redistribution to unmodified binaries with notices.
- **Numerical libraries.** PyTorch reports Intel oneMKL 2022.2. ONNX Runtime’s `ThirdPartyNotices.txt` lists Intel MKL under Intel’s separate binary terms and Eigen under MPL-2.0. Check the Intel components before any deployment requiring only OSI-approved licenses.
- **Other copyleft terms.** The NumPy and SciPy wheels bundle libquadmath (LGPL-2.1-or-later) and GCC runtimes (GPL-3.0 with the GCC Runtime Library Exception). Shapely bundles [GEOS](https://libgeos.org/) 3.14.1 (LGPL-2.1). The [tqdm license](https://github.com/tqdm/tqdm/blob/master/LICENCE) includes MPL-2.0 and MIT. Certifi uses MPL-2.0.

<details>
<summary>Remaining Python distributions and optional example tooling</summary>

These are the remaining dependencies resolved from package metadata for this platform, including test dependencies. Each link identifies the package release.

- **Apache-2.0** · [distro 1.9.0](https://pypi.org/project/distro/1.9.0/), [flatbuffers 26.12.11](https://pypi.org/project/flatbuffers/26.12.11/), [haystack-experimental 0.19.0.post1](https://pypi.org/project/haystack-experimental/0.19.0.post1/), [hf-xet 1.8.2](https://pypi.org/project/hf-xet/1.8.2/), [lazy-imports 1.2.0](https://pypi.org/project/lazy-imports/1.2.0/), [openai 3.68.0](https://pypi.org/project/openai/3.68.0/), [opentelemetry-api 1.46.1](https://pypi.org/project/opentelemetry-api/1.46.1/), [requests 2.34.2](https://pypi.org/project/requests/2.34.2/), [tenacity 9.2.1](https://pypi.org/project/tenacity/9.2.1/), [tzdata 2026.6](https://pypi.org/project/tzdata/2026.6/)
- **Apache-2.0 AND CNRI-Python** · [regex 2026.12.10](https://pypi.org/project/regex/2026.12.10/)
- **Apache-2.0 OR BSD-2-Clause** · [packaging 26.4](https://pypi.org/project/packaging/26.4/)
- **BSD-2-Clause** · [pygments 2.21.0](https://pypi.org/project/pygments/2.21.0/)
- **BSD-3-Clause** · [click 8.5.1](https://pypi.org/project/click/8.5.1/), [cloudpickle 3.1.3](https://pypi.org/project/cloudpickle/3.1.3/), [fsspec 2026.9.0](https://pypi.org/project/fsspec/2026.9.0/), [httpcore2 2.18.1](https://pypi.org/project/httpcore2/2.18.1/), [idna 3.22](https://pypi.org/project/idna/3.22/), [jinja2 3.1.6](https://pypi.org/project/jinja2/3.1.6/), [joblib 1.6.0](https://pypi.org/project/joblib/1.6.0/), [markupsafe 3.0.4](https://pypi.org/project/markupsafe/3.0.4/), [mpmath 1.3.0](https://pypi.org/project/mpmath/1.3.0/), [networkx 3.6.1](https://pypi.org/project/networkx/3.6.1/), [protobuf 7.37.0](https://pypi.org/project/protobuf/7.37.0/), [python-dateutil 4.0.0](https://pypi.org/project/python-dateutil/4.0.0/), [sympy 1.14.0](https://pypi.org/project/sympy/1.14.0/), [threadpoolctl 3.8.0](https://pypi.org/project/threadpoolctl/3.8.0/)
- **MIT** · [annotated-doc 0.0.7](https://pypi.org/project/annotated-doc/0.0.7/), [annotated-types 0.8.0](https://pypi.org/project/annotated-types/0.8.0/), [anyio 4.16.0](https://pypi.org/project/anyio/4.16.0/), [attrs 26.1.0](https://pypi.org/project/attrs/26.1.0/), [charset-normalizer 3.5.3](https://pypi.org/project/charset-normalizer/3.5.3/), [coloredlogs 15.0.1](https://pypi.org/project/coloredlogs/15.0.1/), [filelock 4.6.1](https://pypi.org/project/filelock/4.6.1/), [h11 0.16.0](https://pypi.org/project/h11/0.16.0/), [humanfriendly 10.1](https://pypi.org/project/humanfriendly/10.1/), [iniconfig 2.3.1](https://pypi.org/project/iniconfig/2.3.1/), [jiter 0.19.0](https://pypi.org/project/jiter/0.19.0/), [jsonschema 4.26.0](https://pypi.org/project/jsonschema/4.26.0/), [jsonschema-specifications 2025.9.1](https://pypi.org/project/jsonschema-specifications/2025.9.1/), [more-itertools 11.2.1](https://pypi.org/project/more-itertools/11.2.1/), [narwhals 2.31.0](https://pypi.org/project/narwhals/2.31.0/), [pluggy 1.7.0](https://pypi.org/project/pluggy/1.7.0/), [posthog 8.17.0](https://pypi.org/project/posthog/8.17.0/), [referencing 0.37.0](https://pypi.org/project/referencing/0.37.0/), [rpds-py 2026.9.1](https://pypi.org/project/rpds-py/2026.9.1/), [truststore 0.10.5](https://pypi.org/project/truststore/0.10.5/), [typing-inspection 0.4.5](https://pypi.org/project/typing-inspection/0.4.5/), [urllib3 2.8.0](https://pypi.org/project/urllib3/2.8.0/)
- **MIT OR Apache-2.0** · [sniffio 1.3.1](https://pypi.org/project/sniffio/1.3.1/)
- **MPL-2.0** · [certifi 2026.11.20](https://pypi.org/project/certifi/2026.11.20/)
- **PSF-2.0** · [typing-extensions 4.16.0](https://pypi.org/project/typing-extensions/4.16.0/)

The full environment includes six additional packages outside the dependency graph, including installer tools.

- **BSD-3-Clause** · [httpcore 1.0.9](https://pypi.org/project/httpcore/1.0.9/), [httpx 0.29.0](https://pypi.org/project/httpx/0.29.0/)
- **MIT** · [docstring-parser 0.18.0](https://pypi.org/project/docstring-parser/0.18.0/), [filetype 1.2.0](https://pypi.org/project/filetype/1.2.0/), [pip 23.2.1](https://pypi.org/project/pip/23.2.1/), [setuptools 65.5.0](https://pypi.org/project/setuptools/65.5.0/)

The [public document preparation script](../examples/prepare_public_documents.py) uses a separate installation of [pypdfium2 4.30.0](https://pypi.org/project/pypdfium2/4.30.0/#licensing). Its release declares `(Apache-2.0 OR BSD-3-Clause) AND LicenseRef-PdfiumThirdParty`.

</details>

## Publishing the solution brief

The [brief renderer](../scripts/build-brief.cjs) uses [Showdown 2.1.0](https://github.com/showdownjs/showdown/tree/2.1.0) (MIT) and [Playwright Core 1.57.0](https://github.com/microsoft/playwright/tree/v1.57.0) (Apache-2.0) with Chrome. These tools are specific to [building and checking the PDF](audit-report.md#solution-brief).

## Fresh demo installation

On 1 January 2027, a clean Python 3.11.7 environment on Intel macOS resolved 65 distributions including the installer tools. The following releases differed from the full environment above. All other installed versions matched entries above. The demo installation omits the optional MiniLM stack.

- **Apache-2.0** · [openai 3.77.0](https://pypi.org/project/openai/3.77.0/), [opentelemetry-api 1.46.2](https://pypi.org/project/opentelemetry-api/1.46.2/)
- **BSD-2-Clause** · [pygments 2.21.1](https://pypi.org/project/pygments/2.21.1/)
- **BSD-3-Clause** · [protobuf 7.37.1](https://pypi.org/project/protobuf/7.37.1/)
- **MIT** · [annotated-types 0.9.0](https://pypi.org/project/annotated-types/0.9.0/), [anyio 4.17.0](https://pypi.org/project/anyio/4.17.0/), [attrs 26.2.0](https://pypi.org/project/attrs/26.2.0/), [coloredlogs 15.0.2](https://pypi.org/project/coloredlogs/15.0.2/), [jiter 0.21.0](https://pypi.org/project/jiter/0.21.0/), [posthog 8.21.1](https://pypi.org/project/posthog/8.21.1/), [pyyaml 6.0.5](https://pypi.org/project/pyyaml/6.0.5/), [urllib3 2.8.1](https://pypi.org/project/urllib3/2.8.1/)
- **MPL-2.0 AND MIT** · [tqdm 4.70.2](https://pypi.org/project/tqdm/4.70.2/)
