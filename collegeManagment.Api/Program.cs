using System.Text.Json.Serialization;
using collegeManagment.Api.Models;
using collegeManagment.Api.Services;

var builder = WebApplication.CreateBuilder(args);

builder.Services.ConfigureHttpJsonOptions(options =>
    options.SerializerOptions.Converters.Add(new JsonStringEnumConverter()));
builder.Services.AddOpenApi();
builder.Services.AddCors(options =>
    options.AddDefaultPolicy(policy =>
        policy.WithOrigins("http://localhost:5173")
            .AllowAnyHeader()
            .AllowAnyMethod()));
builder.Services.AddSingleton(new NoticeStore(
    Path.Combine(builder.Environment.ContentRootPath, "App_Data", "notices.json")));

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseCors();
app.UseHttpsRedirection();

app.MapGet("/api/notices", async (bool? includeExpired, NoticeStore store) =>
    Results.Ok(await store.GetNoticesAsync(includeExpired == true)));

app.MapGet("/api/notices/pinned", async (NoticeStore store) =>
    Results.Ok(await store.GetPinnedNoticesAsync()));

app.MapGet("/api/notices/{id:guid}", async (Guid id, NoticeStore store) =>
{
    var notice = await store.GetNoticeAsync(id);
    return notice is null ? Results.NotFound() : Results.Ok(notice);
});

app.MapPost("/api/notices", async (NoticeRequest request, NoticeStore store) =>
{
    var validationErrors = Validate(request);
    if (validationErrors.Count > 0)
    {
        return Results.ValidationProblem(validationErrors);
    }

    var publishedOn = request.PublishedOn ?? DateOnly.FromDateTime(DateTime.UtcNow);
    var result = await store.CreateNoticeAsync(
        request.Title!.Trim(),
        request.Body!.Trim(),
        request.Audience!.Value,
        publishedOn,
        request.Expiration,
        request.IsPinned);

    return result.IsPinnedLimit
        ? Results.Conflict(new { message = "A maximum of 3 active notices can be pinned." })
        : Results.Created($"/api/notices/{result.Notice!.Id}", result.Notice);
});

app.MapPost("/api/notices/{id:guid}/pin", async (Guid id, NoticeStore store) =>
{
    var result = await store.SetPinnedAsync(id, true);
    return result.NotFound
        ? Results.NotFound()
        : result.IsPinnedLimit
            ? Results.Conflict(new { message = "A maximum of 3 active notices can be pinned." })
            : Results.Ok(result.Notice);
});

app.MapPost("/api/notices/{id:guid}/unpin", async (Guid id, NoticeStore store) =>
{
    var result = await store.SetPinnedAsync(id, false);
    return result.NotFound ? Results.NotFound() : Results.Ok(result.Notice);
});

app.Run();

static Dictionary<string, string[]> Validate(NoticeRequest request)
{
    var errors = new Dictionary<string, string[]>();
    var title = request.Title?.Trim();
    var body = request.Body?.Trim();

    if (string.IsNullOrWhiteSpace(title))
    {
        errors["title"] = ["Title is required."];
    }
    else if (title.Length > 120)
    {
        errors["title"] = ["Title must be 120 characters or fewer."];
    }

    if (string.IsNullOrWhiteSpace(body))
    {
        errors["body"] = ["Body is required."];
    }
    else if (body.Length > 2000)
    {
        errors["body"] = ["Body must be 2000 characters or fewer."];
    }

    if (request.Audience is null)
    {
        errors["audience"] = ["Audience is required and must be All, Students, or Faculty."];
    }

    var publishedOn = request.PublishedOn ?? DateOnly.FromDateTime(DateTime.UtcNow);
    if (request.Expiration is { } expiration && expiration <= publishedOn)
    {
        errors["expiration"] = ["Expiration must be after PublishedOn."];
    }

    return errors;
}

public sealed class NoticeRequest
{
    public string? Title { get; init; }
    public string? Body { get; init; }
    public NoticeAudience? Audience { get; init; }
    public DateOnly? PublishedOn { get; init; }
    public DateOnly? Expiration { get; init; }
    public bool IsPinned { get; init; }
}
