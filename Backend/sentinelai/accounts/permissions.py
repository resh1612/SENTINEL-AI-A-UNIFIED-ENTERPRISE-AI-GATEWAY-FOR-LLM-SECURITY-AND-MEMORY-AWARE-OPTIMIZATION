from rest_framework import permissions

class IsAdmin(permissions.BasePermission):
    """
    Allows access only to global admins or users with role='admin'.
    """
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and (request.user.role == 'admin' or request.user.is_superuser))

class IsManager(permissions.BasePermission):
    """
    Allows access to managers and admins.
    """
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and (request.user.role in ['admin', 'manager'] or request.user.is_superuser))

class IsOrganizationAdmin(permissions.BasePermission):
    """
    Allows access if the user is an admin of the organization associated with the object.
    """
    def has_object_permission(self, request, view, obj):
        from organizations.models import Organization
        if isinstance(obj, Organization):
            org = obj
        else:
            org = getattr(obj, 'organization', None)

        if not org:
            return False

        # Superuser always has access
        if request.user.is_superuser:
            return True

        return bool(
            request.user and
            request.user.is_authenticated and
            request.user.organization == org and
            request.user.role == 'admin'
        )
