.PHONY: test run compact compact-zk e2e

test:
	cargo test --workspace
	npm test

run:
	npm run serve:pages

compact:
	npm run compact

compact-zk:
	npm run compact:zk

e2e:
	npm run test:e2e
