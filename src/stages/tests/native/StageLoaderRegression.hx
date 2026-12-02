import haxe.Json;
import sys.io.File;

/** Mirrors the failing StringMap lookup in both official StageData.addObjectsToState implementations. */
class StageLoaderRegression {
  static function main() {
    var data:Dynamic = Json.parse(File.getContent(Sys.args()[0]));
    try {
      var addedObjects:Map<String, Dynamic> = [];
      if (data.objects != null && data.objects.length > 0) {
        var objects:Array<Dynamic> = data.objects;
        for (object in objects) {
          if (addedObjects.exists(object)) continue;
          addedObjects.set(object.name, object);
        }
      }
      Sys.println('SAFE_STAGE_LOADED');
    } catch (error:Dynamic) {
      Sys.println('NATIVE_STAGE_EXCEPTION: ' + error);
      Sys.exit(1);
    }
  }
}