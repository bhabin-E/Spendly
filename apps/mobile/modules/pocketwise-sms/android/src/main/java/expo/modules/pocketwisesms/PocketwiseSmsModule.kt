package expo.modules.pocketwisesms

import android.provider.BaseColumns
import android.provider.Telephony
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class PocketwiseSmsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PocketwiseSms")

    AsyncFunction("getInboxMessages") { minDate: Double, maxDate: Double, afterDate: Double, afterId: Long, limit: Int ->
      val context = requireNotNull(appContext.reactContext)
      val projection = arrayOf(
        BaseColumns._ID,
        Telephony.Sms.ADDRESS,
        Telephony.Sms.DATE,
        Telephony.Sms.BODY
      )
      val selection = "(${Telephony.Sms.DATE} >= ? AND ${Telephony.Sms.DATE} <= ?) AND (${Telephony.Sms.DATE} > ? OR (${Telephony.Sms.DATE} = ? AND ${BaseColumns._ID} > ?))"
      val selectionArgs = arrayOf(
        minDate.toLong().toString(),
        maxDate.toLong().toString(),
        afterDate.toLong().toString(),
        afterDate.toLong().toString(),
        afterId.toString()
      )
      val sortOrder = "${Telephony.Sms.DATE} ASC, ${BaseColumns._ID} ASC LIMIT ${limit.coerceIn(1, 200)}"
      val messages = mutableListOf<Map<String, Any?>>()

      context.contentResolver.query(
        Telephony.Sms.Inbox.CONTENT_URI,
        projection,
        selection,
        selectionArgs,
        sortOrder
      )?.use { cursor ->
        val idIndex = cursor.getColumnIndexOrThrow(BaseColumns._ID)
        val addressIndex = cursor.getColumnIndexOrThrow(Telephony.Sms.ADDRESS)
        val dateIndex = cursor.getColumnIndexOrThrow(Telephony.Sms.DATE)
        val bodyIndex = cursor.getColumnIndexOrThrow(Telephony.Sms.BODY)

        while (cursor.moveToNext()) {
          messages.add(
            mapOf(
              "id" to cursor.getLong(idIndex),
              "sender" to cursor.getString(addressIndex),
              "date" to cursor.getLong(dateIndex),
              "body" to cursor.getString(bodyIndex)
            )
          )
        }
      }

      messages
    }
  }
}
