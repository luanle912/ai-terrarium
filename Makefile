# Deploy targets of the kham-server standard (deploy/README.md, "Docker on kham-server"). The project itself has no
# build step; tests run with `node --test` (CLAUDE.md).
.PHONY: deploy deploy-dry-run deploy-status deploy-logs deploy-rollback deploy-bootstrap

# Deploy kit: verify, package (git archive + VERSION), ship over ssh, back up the DB, preflight build on the
# server, switch the release, check local + public health and version, roll back on failure, log + notify.
DEPLOY := ./deploy/deploy.sh
DEPLOY_REF_ARG = $(if $(REF),--ref $(REF))

deploy:
	SKIP_VERIFY=$(SKIP_VERIFY) $(DEPLOY) deploy $(DEPLOY_REF_ARG)

deploy-dry-run:
	SKIP_VERIFY=$(SKIP_VERIFY) $(DEPLOY) deploy --dry-run $(DEPLOY_REF_ARG)

deploy-status:
	$(DEPLOY) status

deploy-logs:
	$(DEPLOY) logs

deploy-rollback:
	$(DEPLOY) rollback

deploy-bootstrap:
	$(DEPLOY) bootstrap
