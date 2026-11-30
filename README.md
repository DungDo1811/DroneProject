Kết nối docker và ae sẽ truy cập được vào trang localhost: http://localhost:5500
Tải ảnh từ drive về và sắp xếp nó như sau: https://drive.google.com/drive/folders/1Rya2szMuOf-Z5MrWwP_Hbi1IfKn0VQcd?usp=sharing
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
<<<<<<< HEAD
│
├── start_webgis.bat
├── server.py
├── README.md
├── .gitignore  

Sau khi sắp xếp thư mục xong. Ae mở docker desktop và Nhấn đúp vao file start_webgis.bat là sẽ tự động chạy lệnh và mở localhost.
Để dừng thì đóng các tab python, docker titiler.