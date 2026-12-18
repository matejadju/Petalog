FROM node:20

WORKDIR /app
RUN chown node:node /app
USER node

COPY --chown=node:node package*.json ./
RUN npm ci

COPY --chown=node:node . .

EXPOSE 5173

HEALTHCHECK --start-period=30s CMD ["node", "-e", \
  "fetch('http://127.0.0.1:5173/', { redirect: 'error' }).then(r => { if (!r.ok) process.exit(1) }).catch(() => process.exit(1))"]

CMD ["npm", "run", "dev"]
