from django.contrib import admin
from django.urls import path, include
from config.health import health

urlpatterns = [
    path('admin/', admin.site.urls),

    path('api/health/', health, name='health'),

    path('api/auth/', include("users.urls")),
    path('api/', include("api.urls")),
]
