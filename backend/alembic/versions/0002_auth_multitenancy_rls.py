from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0002_auth_multitenancy_rls"
down_revision = "7d2b548f638f"
branch_labels = None
depends_on = None

DEFAULT_ORG_ID = "00000000-0000-0000-0000-000000000001"


def upgrade() -> None:
    org_role = postgresql.ENUM(
        "owner",
        "admin",
        "incident_manager",
        "responder",
        "viewer",
        name="org_role",
        create_type=False,
    )
    org_role.create(op.get_bind(), checkfirst=True)

    op.create_table(
        "organizations",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("slug", sa.String(length=120), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.UniqueConstraint("slug", name="uq_organizations_slug"),
    )
    op.create_index("ix_organizations_slug", "organizations", ["slug"])

    op.create_table(
        "users",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("email", sa.String(length=320), nullable=False),
        sa.Column("password_hash", sa.String(length=255), nullable=False),
        sa.Column("full_name", sa.String(length=200), nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("token_version", sa.Integer(), server_default=sa.text("0"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.UniqueConstraint("email", name="uq_users_email"),
    )
    op.create_index("ix_users_email", "users", ["email"])

    op.create_table(
        "organization_memberships",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("organization_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("role", org_role, server_default="viewer", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.UniqueConstraint("organization_id", "user_id", name="uq_org_memberships_org_user"),
        sa.UniqueConstraint("organization_id", "id", name="uq_org_memberships_org_id"),
    )
    op.create_index("ix_org_memberships_org_id", "organization_memberships", ["organization_id"])
    op.create_index("ix_org_memberships_user_id", "organization_memberships", ["user_id"])

    op.create_table(
        "refresh_tokens",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("organization_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("token_hash", sa.String(length=128), nullable=False),
        sa.Column("replaced_by_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], ondelete="CASCADE"),
        sa.UniqueConstraint("token_hash", name="uq_refresh_tokens_token_hash"),
    )
    op.create_index("ix_refresh_tokens_user_id", "refresh_tokens", ["user_id"])
    op.create_index("ix_refresh_tokens_org_id", "refresh_tokens", ["organization_id"])

    # Add tenant key to incidents (nullable first so any existing rows can be backfilled).
    op.add_column(
        "incidents",
        sa.Column("organization_id", postgresql.UUID(as_uuid=True), nullable=True),
    )
    op.execute(
        f"""
        INSERT INTO organizations (id, slug, name, is_active)
        SELECT '{DEFAULT_ORG_ID}'::uuid, 'default', 'Default Organization', true
        WHERE EXISTS (SELECT 1 FROM incidents WHERE organization_id IS NULL)
        ON CONFLICT (slug) DO NOTHING;
        """
    )
    op.execute(
        f"""
        UPDATE incidents
        SET organization_id = '{DEFAULT_ORG_ID}'::uuid
        WHERE organization_id IS NULL;
        """
    )
    op.alter_column("incidents", "organization_id", nullable=False)
    op.create_foreign_key(
        "fk_incidents_organization_id",
        "incidents",
        "organizations",
        ["organization_id"],
        ["id"],
        ondelete="CASCADE",
    )
    op.create_index("ix_incidents_organization_id", "incidents", ["organization_id"])
    op.create_unique_constraint("uq_incidents_org_id", "incidents", ["organization_id", "id"])

    for table in ("incidents", "organization_memberships", "refresh_tokens"):
        op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY;")
        op.execute(f"ALTER TABLE {table} FORCE ROW LEVEL SECURITY;")

    op.execute(
        """
        CREATE POLICY incidents_tenant_isolation ON incidents
        USING (
            COALESCE(current_setting('app.is_platform_admin', true), 'false') = 'true'
            OR organization_id::text = NULLIF(current_setting('app.current_org_id', true), '')
        )
        WITH CHECK (
            COALESCE(current_setting('app.is_platform_admin', true), 'false') = 'true'
            OR organization_id::text = NULLIF(current_setting('app.current_org_id', true), '')
        );
        """
    )

    op.execute(
        """
        CREATE POLICY memberships_tenant_isolation ON organization_memberships
        USING (
            COALESCE(current_setting('app.is_platform_admin', true), 'false') = 'true'
            OR organization_id::text = NULLIF(current_setting('app.current_org_id', true), '')
        )
        WITH CHECK (
            COALESCE(current_setting('app.is_platform_admin', true), 'false') = 'true'
            OR organization_id::text = NULLIF(current_setting('app.current_org_id', true), '')
        );
        """
    )

    op.execute(
        """
        CREATE POLICY refresh_tokens_tenant_isolation ON refresh_tokens
        USING (
            COALESCE(current_setting('app.is_platform_admin', true), 'false') = 'true'
            OR organization_id::text = NULLIF(current_setting('app.current_org_id', true), '')
        )
        WITH CHECK (
            COALESCE(current_setting('app.is_platform_admin', true), 'false') = 'true'
            OR organization_id::text = NULLIF(current_setting('app.current_org_id', true), '')
        );
        """
    )


def downgrade() -> None:
    op.execute("DROP POLICY IF EXISTS refresh_tokens_tenant_isolation ON refresh_tokens;")
    op.execute("DROP POLICY IF EXISTS memberships_tenant_isolation ON organization_memberships;")
    op.execute("DROP POLICY IF EXISTS incidents_tenant_isolation ON incidents;")

    for table in ("refresh_tokens", "organization_memberships", "incidents"):
        op.execute(f"ALTER TABLE {table} NO FORCE ROW LEVEL SECURITY;")
        op.execute(f"ALTER TABLE {table} DISABLE ROW LEVEL SECURITY;")

    op.drop_constraint("uq_incidents_org_id", "incidents", type_="unique")
    op.drop_index("ix_incidents_organization_id", table_name="incidents")
    op.drop_constraint("fk_incidents_organization_id", "incidents", type_="foreignkey")
    op.drop_column("incidents", "organization_id")

    op.drop_table("refresh_tokens")
    op.drop_table("organization_memberships")
    op.drop_table("users")
    op.drop_table("organizations")

    postgresql.ENUM(name="org_role").drop(op.get_bind(), checkfirst=True)