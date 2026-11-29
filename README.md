Kết nối docker và ae sẽ truy cập được vào trang localhost: http://localhost:5500
Tải ảnh từ drive về và sắp xếp nó như sau: https://drive.google.com/drive/folders/1Rya2szMuOf-Z5MrWwP_Hbi1IfKn0VQcd?usp=drive_link
Thư muc có câu trúc:
DroneProject/
├── data/
│   ├── processed/
│   │   └── BTLXLA_cog.tif
│   ├── analysis/
│   │   └── BTLXLA_VARI_cog.tif
│   └── yolo/
│       └── predictions/
│           └── yolo_obb.geojson
│
├── webgis/
│   ├── index.html
│   ├── app.js
│   └── style.css
│
└── server.py

B1: Buộc tải bài tập lớn này về máy.
B2: Chạy lần lượt lệnh này trong powershell:
  cd 'thư mục gốc'\DroneProject
  python server.py
B3: Trên laptop ae đã có docker và chạy lệnh này trong powershell tab mới:
  cd 'thư mục gốc'\DroneProject
  docker run --rm -p 8000:8000 `
  -v "${PWD}\data\processed:/data" `
  -v "${PWD}\data\analysis:/analysis" `
  ghcr.io/developmentseed/titiler:latest `
  uvicorn titiler.application.main:app --host 0.0.0.0 --port 8000 --workers 1
