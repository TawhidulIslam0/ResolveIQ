from alembic import op
import sqlalchemy as sa

revision = "0003_seq_refresh_fk"
down_revision = "0002_auth_multitenancy_rls"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("CREATE SEQUENCE IF NOT EXISTS incident_number_seq")
    op.execute(
        """
        SELECT setval(
            'incident_number_seq',
            COALESCE((SELECT MAX(incident_number) FROM incidents), 0) + 1,
            false
        )
        """
    )
    op.alter_column(
        "incidents",
        "incident_number",
        existing_type=sa.Integer(),
        server_default=sa.text("nextval('incident_number_seq'::regclass)"),
    )
    op.create_foreign_key(
        "fk_refresh_tokens_replaced_by_id",
        "refresh_tokens",
        "refresh_tokens",
        ["replaced_by_id"],
        ["id"],
        ondelete="SET NULL",
    )


def downgrade() -> None:
    op.drop_constraint(
        "fk_refresh_tokens_replaced_by_id",
        "refresh_tokens",
        type_="foreignkey",
    )
    op.alter_column(
        "incidents",
        "incident_number",
        existing_type=sa.Integer(),
        server_default=None,
    )
    op.execute("DROP SEQUENCE IF EXISTS incident_number_seq")
