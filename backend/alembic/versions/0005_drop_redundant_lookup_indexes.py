from alembic import op

revision = "0005_drop_redundant_indexes"
down_revision = "0004_incident_org_index"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_index("ix_organizations_slug", table_name="organizations")
    op.drop_index("ix_users_email", table_name="users")


def downgrade() -> None:
    op.create_index("ix_users_email", "users", ["email"])
    op.create_index("ix_organizations_slug", "organizations", ["slug"])
