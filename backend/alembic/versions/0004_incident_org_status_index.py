from alembic import op

revision = "0004_incident_org_index"
down_revision = "0003_seq_refresh_fk"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_index(
        "ix_incidents_org_status_created",
        "incidents",
        ["organization_id", "status", "created_at"],
    )


def downgrade() -> None:
    op.drop_index("ix_incidents_org_status_created", table_name="incidents")
