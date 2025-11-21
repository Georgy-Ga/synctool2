# Используем Node.js 18 на Debian Bullseye
FROM node:18-bullseye

# -------------------------------
# Устанавливаем зависимости для Chrome + Xvfb
# -------------------------------
RUN apt-get update && apt-get install -y --no-install-recommends \
    wget gnupg ca-certificates fonts-liberation \
    libatk-bridge2.0-0 libatk1.0-0 libcups2 libdrm2 \
    libxkbcommon0 libgbm1 libxcomposite1 libxrandr2 \
    libxdamage1 libxfixes3 libpango-1.0-0 libnss3 libasound2 \
    libxshmfence1 libx11-xcb1 libgtk-3-0 libxcb-dri3-0 \
    xvfb \
    && rm -rf /var/lib/apt/lists/*

# -------------------------------
# Устанавливаем Google Chrome
# -------------------------------
RUN wget -q -O - https://dl.google.com/linux/linux_signing_key.pub | apt-key add - \
 && echo "deb [arch=amd64] http://dl.google.com/linux/chrome/deb/ stable main" \
    > /etc/apt/sources.list.d/google-chrome.list \
 && apt-get update \
 && apt-get install -y --no-install-recommends google-chrome-stable \
 && rm -rf /var/lib/apt/lists/*

# -------------------------------
# Рабочая директория и зависимости Node.js
# -------------------------------
WORKDIR /usr/src/app
COPY package*.json ./
RUN npm install --production

# -------------------------------
# Копируем весь проект
# -------------------------------
COPY . .

# -------------------------------
# Переменные окружения
# -------------------------------
ENV DISPLAY=:99
# Ограничиваем Node.js до 2GB памяти
ENV NODE_OPTIONS="--max-old-space-size=2048"

# -------------------------------
# Команда запуска
# -------------------------------
CMD ["sh", "-c", "Xvfb :99 -screen 0 1600x900x24 & node index.js"]