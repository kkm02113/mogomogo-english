# PDF 출력 글꼴

Typst 서버 렌더러가 로컬 파일 바이트로만 읽는다. 브라우저/컴파일러에서 외부 글꼴을 내려받지 않는다. 원본 시험지의 상용 글꼴을 복사하지 않았다.

| 파일 | 용도 | 라이선스 |
| --- | --- | --- |
| NanumMyeongjo-Regular/Bold.ttf | serif 본문 | NanumMyeongjo-OFL.txt |
| NanumGothic-Regular/Bold.ttf | sans 본문·발문·머리말 | OFL.txt (Nanum 계열) |
| NotoSansSymbols.ttf | ①~⑤ 등 기호 fallback | NotoSansSymbols-OFL.txt |

기존 NanumGothic-Regular를 제외한 추가 파일 출처는 Google Fonts 저장소 커밋 `c30b221beb0c1da59d563feb91ec8656a1fa972a`다. [명조 및 라이선스](https://github.com/google/fonts/tree/c30b221beb0c1da59d563feb91ec8656a1fa972a/ofl/nanummyeongjo), [고딕](https://github.com/google/fonts/tree/c30b221beb0c1da59d563feb91ec8656a1fa972a/ofl/nanumgothic), [기호 및 라이선스](https://github.com/google/fonts/tree/c30b221beb0c1da59d563feb91ec8656a1fa972a/ofl/notosanssymbols). 변경·서브셋 처리 없이 배포 파일을 그대로 포함한다.

SHA-256:

```
76f45ef4a6bcff344c837c95a7dcc26e017e38b5846d5ae0cdcb5b86be2e2d31  NanumGothic-Regular.ttf
f96298f9fb18e364d2370f4c3ce948ac67a2b61af992d7234bc15c42b033c674  NanumGothic-Bold.ttf
7ed9e8653a8ed04285d51dc343ffea6eb3d9c73afc27383ea8929ee4ffd03205  NanumMyeongjo-Regular.ttf
bc9ed8e60d93fe6db054b8fb988481b625f2eef8cb2317ad0e9834681b8fe3f3  NanumMyeongjo-Bold.ttf
f7e7e04b4a24b6c78893d50cbfd2b2f6cae49617ab047bfef668d252adb128f7  NotoSansSymbols.ttf
```

본문 글꼴의 U+2460~2464가 비어 있어 기호 fallback을 항상 함께 등록한다. 굵은 글씨도 해당 Bold 원본을 등록한다.
