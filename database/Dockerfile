# The database folder builds PostgreSQL with current OS packages and patched Gosu.
FROM golang:1.26.12-alpine3.25@sha256:d8fb4fff81351d1107e8cf6e1e542e556dcb78bb55e70631c65813e4a4e685dd AS gosu-build
RUN apk upgrade --no-cache \
  && apk add --no-cache git
WORKDIR /src
RUN git init \
  && git remote add origin https://github.com/tianon/gosu.git \
  && git fetch --depth=1 origin 29b939aa5bd4dc588af765b8248f6e39150d2565 \
  && git checkout --detach FETCH_HEAD \
  && CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/gosu .

FROM postgres:16.16-alpine3.25@sha256:38fc304aa5b136f221507ef048367b45c83eb46f171b72bb944de128966a79d6 AS postgres-base
RUN apk upgrade --no-cache \
  && rm -f /usr/local/bin/gosu /usr/local/bin/su-exec

FROM scratch
COPY --from=postgres-base / /
COPY --from=gosu-build /out/gosu /usr/local/bin/gosu
ENV PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin" \
  PG_MAJOR=16 \
  PG_VERSION=16.16 \
  PG_SHA256=9d5cd8633043b75740d5d59749c6b7365e6aeb53c47098b1a5e80bb18f87881a \
  PGDATA=/var/lib/postgresql/data
VOLUME ["/var/lib/postgresql/data"]
EXPOSE 5432
STOPSIGNAL SIGINT
ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["postgres"]
