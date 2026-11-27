@echo off
chcp 65001 >nul
cd /d %~dp0
echo ============================================
echo  《洛神赋图》数字图鉴 · 本地预览
echo  http://127.0.0.1:8080/site/
echo  按 Ctrl+C 停止服务
echo ============================================
start "" "http://127.0.0.1:8080/site/"
python -m http.server 8080
