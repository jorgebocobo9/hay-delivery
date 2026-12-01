#!/bin/bash
# Block any shell command that touches a .env file, except .env.example
input=$(cat)
cmd=$(printf '%s' "$input" | sed 's/\.env\.example//g')
if printf '%s' "$cmd" | grep -Eq '(^|[^[:alnum:]_])\.env'; then
  echo "Blocked: shell access to .env files is not allowed in this repo." >&2
  exit 2
fi
exit 0
