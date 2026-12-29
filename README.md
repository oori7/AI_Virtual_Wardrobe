# AI Virtual Wardrobe — GitHub Pages 배포판

한 장의 사진으로 무한한 스타일. 비공식 SNOW 신규 기능 제안 MVP입니다.

## 배포 구조

```
GitHub Pages (docs/ · 공개 HTTPS)
  ├─ 모바일 UI / 웹 편집기 / 촬영 / 갤러리 / 결과 저장
  ├─ 브라우저 IndexedDB: 저장한 편집 결과 및 MY CLOSET
  └─ 실제 AI 편집 요청 → 별도의 Cloudflare Worker → OpenAI Images API
                         (API 키 및 접속 코드: Worker의 Secret)
```

**CMD에서 API 키를 반복 입력할 필요가 없습니다.** API 키는 Cloudflare Worker에 한 번만 등록합니다. API 키는 GitHub 파일, GitHub Pages의 JS, 브라우저 입력란 또는 URL에 넣지 마세요. 공개 링크의 일반 방문자는 무료 시연 화면을 탐색할 수 있고, 별도 접속 코드를 아는 사람만 AI 편집을 실행할 수 있습니다.

## 1. GitHub Pages에 화면 공개

1. [GitHub](https://github.com/new)에서 새 저장소(예: `ai-virtual-wardrobe`)를 만들고 Public을 선택합니다. 공개될 사진·코드에 개인정보가 없는지 확인하세요.
2. 이 ZIP을 압축 해제하고, 안의 프로젝트 **폴더 내부**에 있는 `docs`, `backend`, `README.md`, `.gitignore`를 저장소 루트에 업로드합니다. GitHub의 Add file → Upload files를 사용할 수 있습니다. ZIP 자체를 올리지 않습니다.
3. GitHub 저장소 **Settings → Pages → Build and deployment**에서 Source를 **Deploy from a branch**, Branch를 **main**, Folder를 **/docs**로 설정하고 Save합니다.
4. Pages에 표시된 실제 주소(예: `https://your-name.github.io/ai-virtual-wardrobe/`)를 엽니다. 최초 배포가 완료되는 데 시간이 걸릴 수 있습니다.

카메라 접근은 HTTPS와 기기의 카메라 권한이 필요합니다. GitHub Pages는 정적 호스팅이므로 Python 서버를 실행할 수 없습니다. 이 단계까지만 완료하면 무료 일러스트 시연, 사진 업로드, 카메라, 갤러리 저장, 모바일 색상 시연을 이용할 수 있습니다. 실제 의상 교체는 2단계를 마쳐야 합니다.

## 2. Cloudflare Worker에 AI 서버 배포 (한 번만 설정)

1. [Cloudflare 대시보드](https://dash.cloudflare.com/)에서 계정을 만들거나 로그인합니다.
2. **Workers & Pages → Create application → Create Worker**에서 Worker를 하나 생성합니다(예: `ai-virtual-wardrobe-api`). 기본 Worker를 배포합니다.
3. Worker 코드 편집 화면에서 이 프로젝트의 `backend/worker.mjs` 전체 코드를 복사하여 기존 예시 코드 대신 붙여 넣고 Deploy합니다. Git 저장소로 배포하고 싶다면 `backend/wrangler.jsonc`와 함께 Wrangler 설정을 사용할 수도 있습니다.
4. Worker **Settings → Variables and Secrets**에서 다음 값들을 등록하고 Deploy합니다.

| 변수 이름 | 종류 | 입력할 값 |
|---|---|---|
| `OPENAI_API_KEY` | **Secret** | 본인의 실제 OpenAI API 키 (GitHub에는 절대 입력하지 않기) |
| `ACCESS_CODE` | **Secret** | 비밀번호 관리자로 생성한 최소 24자 이상의 충분히 긴 무작위 접속 코드. API 키와 별개여야 함 |
| `ALLOWED_ORIGIN` | Text | GitHub Pages의 origin. 예: `https://your-name.github.io` (저장소 경로와 마지막 /는 제외) |
| `OPENAI_IMAGE_MODEL` | Text, 선택 | 기본값 `gpt-image-2.6-sunburst` |
| `OPENAI_IMAGE_QUALITY` | Text, 선택 | `low`, `medium`(기본), `high` |

5. 배포된 Worker의 HTTPS 주소를 확인합니다(예: `https://ai-virtual-wardrobe-api.계정-subdomain.workers.dev`). 주소는 공개해도 되지만 **OPENAI_API_KEY와 ACCESS_CODE 값은 공개하지 않습니다.**

## 3. GitHub Pages에서 실제 AI 이용

1. GitHub Pages 첫 화면에서 **AI 서버 연결**을 누릅니다.
2. Worker의 HTTPS 주소와 2단계에서 생성한 **별도 접속 코드**를 입력합니다. 이 입력란에 OpenAI API 키를 넣지 않습니다.
3. 개인 기기라면 **이 브라우저에 접속 코드 기억하기**를 선택할 수 있습니다. 공용 기기에서는 선택하지 마세요.
4. 연결 확인이 성공하면 **AI 연결됨 · 설정**이 표시됩니다.
5. 편집 → 갤러리 또는 사진 찍기 → AI 옷장 → 옷 정돈/교체 → 결과 저장의 흐름으로 사용합니다.

선택 사항: 저장소의 `docs/config.js`에서 `apiBase`에 Worker의 공개 URL만 입력해두면 방문자에게 주소가 기본 표시됩니다. API 키나 접속 코드는 해당 파일에 절대 넣지 않습니다.

## 4. 포트폴리오 공개 시 유의 사항

- 공개 링크는 기본적으로 무료 시연 모드입니다. 면접관 등에게 실제 AI 편집 접근 권한을 주려면 별도의 접속 코드를 비공개로 전달하고, 사용 종료 후 Worker에서 코드를 변경하세요.
- AI 편집마다 OpenAI API 요금이 발생할 수 있습니다. Worker는 허용된 Origin과 접속 코드를 검증하지만 별도의 강제 월간 과금 한도는 구현하지 않았습니다. OpenAI 프로젝트 사용량 모니터링과 예산 알림을 설정하세요.
- 사용자가 저장한 결과는 기본적으로 본인의 브라우저에만 저장됩니다. GitHub 공개 갤러리 폴더에 자동 업로드되거나 다른 기기와 동기화되지 않습니다. 기기에 다운로드할 수 있습니다.
- AI 편집 실행 시 선택한 사진과 개인 의상 참조 이미지(선택 시)가 Worker 및 OpenAI로 전송됩니다. Worker 코드는 사진 및 결과를 별도 저장하지 않지만 OpenAI의 데이터 처리 정책은 별도입니다.
- `docs/gallery`의 기본 예시 이미지는 공개 배포용 AI 생성 예시입니다. 새 예시를 추가할 때는 공개 가능한 이미지인지 판단한 후, `manifest.json`에도 파일 이름과 표시 이름을 추가하세요.
- 로컬 서버의 `gallery/saved-*`에 있던 개인 결과 사진은 GitHub에 올리지 마세요.

## 5. 코드 및 검증

- `docs/index.html`: 모바일 편집 화면, 카메라, 갤러리
- `docs/web.html`: 웹 편집 화면
- `docs/backend.js`: API 서버 연결 UI, 접속 코드 확인, 요청 전달
- `docs/gallery.js`: 브라우저 갤러리 및 결과 저장
- `docs/config.js`: 공개 backend URL 옵션
- `backend/worker.mjs`: 보안 검증 후 실제 OpenAI 이미지 편집 요청
- `backend/test_worker.mjs`: 모의 API 테스트. 네트워크 요청이나 실제 과금 없음

개발자는 `node backend/test_worker.mjs`로 인증/Origin/사진 검증/정상 이미지 요청 테스트를 실행할 수 있습니다. 실제 Worker 배포 및 OpenAI API의 결과 품질은 사용자의 계정과 키 연결 뒤 확인해야 합니다.

공식 문서:
- [GitHub Pages 게시 소스 설정](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
- [Cloudflare Worker 대시보드 배포](https://developers.cloudflare.com/workers/get-started/dashboard/)
- [Cloudflare Worker Secrets](https://developers.cloudflare.com/workers/configuration/secrets/)
- [OpenAI Image API](https://developers.openai.com/api/docs/guides/image-generation)
